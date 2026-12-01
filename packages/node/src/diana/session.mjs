import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  encodeDeployData,
  encodeFunctionData,
  formatEther,
  keccak256,
  parseEther,
} from "viem";
import { generatePrivateKey } from "viem/accounts";
import { sealKeysFromSeed } from "@qorechain/qoreseal";
import { clients, readSecret } from "@fhish/node/src/lib.mjs";
import { ROOT, artifact, abi } from "../local.mjs";
import { get, nativeReceipt, sendNative, signerFor } from "./native.mjs";

export { ROOT, artifact, abi, get, sleep };
export const upstream = path.resolve(
  process.env.FHISH_DIANA_ROOT ?? path.join(ROOT, "../fhish-qore"),
);
export const dep = JSON.parse(
  fs.readFileSync(path.join(upstream, "deployments/diana.json")),
);
export const dir = path.join(ROOT, ".data/diana-election");
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
export const roles = [
  "organiser",
  ...Array.from({ length: 5 }, (_, i) => "voter" + (i + 1)),
];
export const pub = clients("diana").pub;
export const proofPath = path.join(ROOT, "docs/proof/diana-e2e.json");
export const proof = fs.existsSync(proofPath)
  ? JSON.parse(fs.readFileSync(proofPath))
  : {
      network: "qorechain-diana",
      chainId: 9800,
      status: "provisioning",
      accounts: {},
      transactions: {},
    };
export function put(file, obj) {
  fs.writeFileSync(
    file + ".tmp",
    JSON.stringify(obj, (_, v) => (typeof v === "bigint" ? String(v) : v), 2) +
      "\n",
  );
  fs.renameSync(file + ".tmp", file);
}
export const save = () => put(proofPath, proof);
function createSecret(file, generate) {
  if (!fs.existsSync(file))
    fs.writeFileSync(file, generate(), { flag: "wx", mode: 0o600 });
  return readSecret(file);
}
export function participant(role) {
  assert(roles.includes(role));
  const prefix = path.join(dir, role);
  if (proof.accounts[role]) {
    for (const ext of [".evm", ".dsa", ".seal"])
      assert(
        fs.existsSync(prefix + ext),
        "Missing original " + role + " identity",
      );
  }
  const eth = createSecret(prefix + ".evm", generatePrivateKey);
  createSecret(prefix + ".dsa", () => randomBytes(32).toString("hex"));
  const seal = createSecret(prefix + ".seal", () =>
    randomBytes(32).toString("hex"),
  );
  const signer = signerFor(eth, prefix + ".dsa");
  if (proof.accounts[role])
    assert.equal(proof.accounts[role].hex, signer.sender.hex);
  return {
    ...clients("diana", eth),
    ...signer,
    sealKeys: sealKeysFromSeed(Buffer.from(seal, "hex")),
  };
}
export async function preflight() {
  assert.equal(await pub.getChainId(), 9800);
  for (const [name, address] of Object.entries({
    FhishExecutor: dep.executor,
    FhishDecryptionOracle: dep.oracle,
    SealKeyRegistry: dep.sealKeys,
    FhishSettlement: dep.settlement,
    FhishCommittee: dep.committee,
  })) {
    assert.equal(
      keccak256(await pub.getCode({ address })),
      dep.txs[name].runtimeCodeHash,
    );
  }
}
const originalJournal = { transactions: proof.transactions, save };

export async function native(
  name,
  signer,
  messages,
  mode = "hybrid",
  guard = (fee) => assert(fee < 200000n),
  journal = originalJournal,
) {
  const old = journal.transactions[name];
  if (old?.block) return old;
  const receipt = old
    ? await nativeReceipt(old.hash, mode)
    : await sendNative(
        signer,
        messages,
        mode,
        (hash) => {
          journal.transactions[name] = { hash };
          journal.save();
        },
        guard,
      );
  journal.transactions[name] = receipt;
  journal.save();
  console.log(name, receipt.hash, receipt.block);
  return receipt;
}
export async function evmReceipt(hash) {
  const rc = await pub.waitForTransactionReceipt({
    hash,
    pollingInterval: 1500,
  });
  assert.equal(rc.status, "success", "Reverted EVM transaction " + hash);
  const q = new URLSearchParams({
    query: "ethereum_tx.ethereumTxHash='" + hash + "'",
  });
  for (let i = 0; i < 25; i++) {
    const response = await get("/cosmos/tx/v1beta1/txs?" + q);
    const t = response.tx_responses.find(
      (t) => BigInt(t.height) === rc.blockNumber,
    );
    if (t) {
      assert.equal(Number(t.code), 0);
      return {
        hash,
        nativeHash: t.txhash,
        block: Number(rc.blockNumber),
        gasUsed: String(rc.gasUsed),
        feeQor: formatEther(rc.effectiveGasPrice * rc.gasUsed),
        explorer: "https://explore.qore.network/tx/" + t.txhash,
        ...(rc.contractAddress ? { contractAddress: rc.contractAddress } : {}),
      };
    }
    await sleep(1500);
  }
  throw Error("Awaiting native explorer index for " + hash);
}
export async function evm(name, who, call, journal = originalJournal) {
  let entry = journal.transactions[name];
  if (!entry) {
    const data = call.bytecode
      ? encodeDeployData(call)
      : encodeFunctionData(call);
    const gasPrice = await pub.getGasPrice();
    assert(gasPrice <= 150000000000n);
    const args = { to: call.address, data, gasPrice, type: "legacy" };
    const estimate = await pub.estimateGas({ ...args, account: who.account });
    const gas = (estimate * 115n) / 100n + 5000n;
    assert(gas * gasPrice <= parseEther("0.8"), "EVM fee ceiling");
    journal.checkFee?.(gas * gasPrice);
    const prepared = await who.wallet.prepareTransactionRequest({
      ...args,
      gas,
    });
    const signed = await who.account.signTransaction(prepared);
    const hash = keccak256(signed);
    entry = journal.transactions[name] = { hash };
    journal.save();
    assert.equal(
      await who.wallet.sendRawTransaction({ serializedTransaction: signed }),
      hash,
    );
  }
  if (!entry.block) {
    entry = journal.transactions[name] = await evmReceipt(entry.hash);
    journal.save();
    console.log(name, entry.hash, entry.block);
  }
  return entry;
}
export const read = (address, contract, functionName, args = [], blockNumber) =>
  pub.readContract({
    address,
    abi: abi(contract),
    functionName,
    args,
    blockNumber,
  });
export function run(main) {
  const lock = path.join(dir, "operator.pid");
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, "utf8"));
    try {
      process.kill(pid, 0);
      throw Error("Diana operator already running");
    } catch (err) {
      if (err.code !== "ESRCH") throw err;
    }
    fs.unlinkSync(lock);
  }
  fs.writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  main()
    .catch((e) => {
      console.error(
        String(e.shortMessage ?? e.message)
          .split("\n")
          .slice(0, 3)
          .join(" ")
          .replace(/(?:0x)?[a-f0-9]{65,}/gi, "[bytes omitted]")
          .slice(0, 450),
      );
      process.exitCode = 1;
    })
    .finally(() => {
      if (fs.readFileSync(lock, "utf8") === String(process.pid))
        fs.unlinkSync(lock);
    });
}
