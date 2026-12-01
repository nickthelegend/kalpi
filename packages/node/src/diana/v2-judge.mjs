// A test judge for the QoreX wallet path: a fresh BIP-39 mnemonic (kept in .data, mode 600, never printed) whose
// accounts are derived exactly as QoreX derives them (native secp256k1 at m/44'/118'/0'/0/0 and the canonical
// ML-DSA-87 key of that qor1 address). The organiser funds it with 0.16 test QOR and it registers its ML-DSA-87 key
// natively, so the official @qorechain/qorex-wallet-mock can stand in for QoreX in a browser test.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateMnemonic, english } from "viem/accounts";
import { addressFromPublicKey, buildRegisterPqKeyMessage, deriveCanonicalPqKey, deriveClassicalKey } from "@qorechain/qoresign";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { field, message, nativeReceipt, sendNative } from "./native.mjs";
import { ROOT, dir, participant, put, run } from "./session.mjs";

const recordPath = path.join(ROOT, "docs/proof/diana-v2.json");
const record = JSON.parse(fs.readFileSync(recordPath));
const save = () => put(recordPath, record);
const file = path.join(dir, "judge.mnemonic");

export function judge(index = 0) {
  if (!fs.existsSync(file)) fs.writeFileSync(file, generateMnemonic(english), { flag: "wx", mode: 0o600 });
  const mnemonic = fs.readFileSync(file, "utf8").trim();
  const classical = deriveClassicalKey({ mnemonic, type: "secp256k1", index });
  const sender = addressFromPublicKey(classical.publicKey, "secp256k1");
  const pq = deriveCanonicalPqKey({ mnemonic, address: sender.bech32 });
  return { mnemonic, classical, pq, sender };
}

async function step(name, signer, messages, mode) {
  const old = record.transactions[name];
  if (old?.block) return old;
  const receipt = old ? await nativeReceipt(old.hash, mode) : await sendNative(signer, messages, mode, (hash) => { record.transactions[name] = { hash }; save(); }, (fee) => assert(fee < 200000n));
  record.transactions[name] = receipt;
  save();
  console.log(name, receipt.hash, receipt.block);
}

run(async () => {
  const index = Number(process.argv[2] ?? 0);
  const j = judge(index);
  const tag = index ? "testJudge" + index : "testJudge";
  record.accounts[tag] = { native: j.sender.bech32, hex: j.sender.hex, derivation: `m/44'/118'/0'/0/${index} + canonical ML-DSA-87 (as QoreX)` };
  save();
  // The funding account (default the organiser); pass another provisioned role when the organiser is busy elsewhere.
  const org = participant(process.argv[3] ?? "organiser");
  await step("fund." + tag, org, [{
    typeUrl: "/cosmos.bank.v1beta1.MsgSend",
    value: message(field(1, org.sender.bech32), field(2, j.sender.bech32), field(3, message(field(1, "uqor"), field(2, "60000")))),
  }], "hybrid");
  // registering an ML-DSA-87 key costs about 0.085 test QOR in fees (measured): top up once
  await step("fund." + tag + ".topUp", org, [{
    typeUrl: "/cosmos.bank.v1beta1.MsgSend",
    value: message(field(1, org.sender.bech32), field(2, j.sender.bech32), field(3, message(field(1, "uqor"), field(2, "100000")))),
  }], "hybrid");
  await step(tag + ".registerMLDSA", j, [
    buildRegisterPqKeyMessage({ chainId: "qorechain-diana", account: j.sender.bech32, pqKey: j.pq, classicalPublicKey: j.classical.publicKey }),
  ], "classicalOnly");
  const k = await fetchPqKeyStatus({ rest: "https://api-testnet.qore.host", address: j.sender.bech32 });
  assert(k.registered && k.possessionProven && Buffer.from(k.publicKey).equals(j.pq.publicKey), "test judge key not registered");
  console.log("test judge", j.sender.bech32, j.sender.hex, "ML-DSA-87 key registered");
});
