// Hybrid Cosmos SIGN_MODE_DIRECT, using the same QoreSign library as Fhish.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { createHash } from "node:crypto";
import {
  addressFromPublicKey,
  classicalKeyFromPrivate,
  encodeAny,
  fromHex,
  pqKeyFromSeed,
  signHybrid,
} from "@qorechain/qoresign";
import { broadcastTx, simulateTx } from "@qorechain/qoresign/network";

const rest = "https://api-testnet.qore.host";
const chainId = "qorechain-diana";
export async function get(route) {
  const r = await fetch(rest + route, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error("Native REST returned HTTP " + r.status);
  return r.json();
}

// Only unsigned varints and length-delimited fields occur in these four protobuf messages.
function varint(value) {
  let n = BigInt(value);
  assert(n >= 0n);
  const bytes = [];
  while (n > 127n) {
    bytes.push(Number(n & 127n) | 128);
    n >>= 7n;
  }
  bytes.push(Number(n));
  return Buffer.from(bytes);
}
export function field(number, value) {
  if (typeof value === "bigint")
    return Buffer.concat([varint(number * 8), varint(value)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes]);
}
export const message = (...parts) => Buffer.concat(parts);
const keyBytes = (file) =>
  fromHex(readFileSync(file, "utf8").trim().replace(/^0x/, ""));

export function signerFor(evmKey, seedFile) {
  const classical = classicalKeyFromPrivate(fromHex(evmKey), "eth_secp256k1");
  const pq = pqKeyFromSeed(keyBytes(seedFile));
  return {
    classical,
    pq,
    sender: addressFromPublicKey(classical.publicKey, classical.type),
  };
}
export async function sendNative(
  { classical, pq, sender },
  messages,
  mode,
  submitted,
  feeGuard,
) {
  const { account } = await get(
    "/cosmos/auth/v1beta1/accounts/" + sender.bech32,
  );
  const native = account.base_account ?? account;
  const bodyBytes = message(...messages.map((m) => field(1, encodeAny(m))));
  // QoreX's native accounts are Cosmos secp256k1 (m/44'/118'); the operator accounts here are eth_secp256k1.
  const pubKey = encodeAny({
    typeUrl:
      classical.type === "secp256k1"
        ? "/cosmos.crypto.secp256k1.PubKey"
        : "/cosmos.evm.crypto.v1.ethsecp256k1.PubKey",
    value: field(1, classical.publicKey),
  });
  const sequence = BigInt(native.sequence);
  const signer = message(
    field(1, pubKey),
    field(2, field(1, field(1, 1n))),
    ...(sequence ? [field(3, sequence)] : []),
  );
  function sign(gas) {
    const coin = message(field(1, "uqor"), field(2, String((gas + 9n) / 10n)));
    const fee = message(field(1, coin), field(2, gas));
    return signHybrid({
      chainId,
      mode,
      classicalKey: classical,
      pqKey: pq,
      bodyBytes,
      authInfoBytes: message(field(1, signer), field(2, fee)),
      accountNumber: BigInt(native.account_number),
      signBytesVersion: "v2",
    }).txBytes;
  }
  const sim = await simulateTx({
    rest,
    txBytes: sign(850000n),
    exactSimulation: true,
  });
  assert(sim.gasUsed > 0n);
  const gas = (sim.gasUsed * 110n + 99n) / 100n + 5000n;
  const feeUqor = (gas + 9n) / 10n;
  await feeGuard(feeUqor);
  const txBytes = sign(gas);
  const hash = createHash("sha256").update(txBytes).digest("hex").toUpperCase();
  submitted(hash);
  const sent = await broadcastTx({ rest, txBytes });
  if (sent.code !== 0)
    throw Error("Native admission " + sent.code + " " + sent.log);
  assert.equal(sent.txhash, hash);
  return nativeReceipt(hash, mode);
}

export async function nativeReceipt(hash, mode) {
  for (let i = 0; i < 65; i++) {
    const tx = await get("/cosmos/tx/v1beta1/txs/" + hash).catch(() => null);
    if (!tx) {
      await wait(2000);
      continue;
    }
    const receipt = tx.tx_response;
    assert.equal(Number(receipt.code), 0);
    if (mode === "hybrid")
      assert(
        receipt.events.some(
          (e) =>
            e.type === "pqc_hybrid_verify" &&
            e.attributes.some(
              (a) => a.key === "status" && a.value === "verified",
            ),
        ),
      );
    return {
      hash,
      block: Number(receipt.height),
      gasUsed: receipt.gas_used,
      feeUqor: tx.tx.auth_info.fee.amount[0].amount,
      explorer: "https://explore.qore.network/tx/" + hash,
    };
  }
  throw Error("Timed out waiting for native receipt " + hash);
}

export function windowMessage(signer, targets, count, blocks, allowanceUqor) {
  return {
    typeUrl: "/qorechain.pqc.v1.MsgOpenEVMWindow",
    value: message(
      field(1, signer.sender.bech32),
      field(2, BigInt(blocks)),
      field(3, BigInt(count)),
      field(4, String(allowanceUqor)),
      ...targets.map((t) => field(6, t)),
    ),
  };
}
