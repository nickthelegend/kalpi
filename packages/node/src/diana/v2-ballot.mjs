// End-to-end check of the wallet path on Diana, without a browser: voter5 signs a ballot exactly as a QoreX wallet
// does (QoreSign message bytes, its registered ML-DSA-87 key), and the relayer core submits it with voteSigned.
// Usage: node packages/node/src/diana/v2-ballot.mjs <choice 0..2>
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hexToBytes, toHex } from "viem";
import * as wasm from "node-tfhe";
import { messagePqSignBytes, pqVerify } from "@qorechain/qoresign";
import { mldsa87 } from "@qorechain/pqc";
import { encryptWasm, fetchPublicKey } from "@fhish/node/src/client.mjs";
import { readSecret } from "@fhish/node/src/lib.mjs";
import { ROOT, abi, dir, participant, pub, put, run } from "./session.mjs";
import { relayBallot } from "../../../app/api/_relay.mjs";

const recordPath = path.join(ROOT, "docs/proof/diana-v2.json");
const record = JSON.parse(fs.readFileSync(recordPath));
const RELAYER_URL = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/proof/diana-e2e.json"))).service.url;

run(async () => {
  const choice = BigInt(process.argv[2] ?? "1");
  if (record.transactions["walletBallot.voter5"]?.block) return console.log("already relayed", record.transactions["walletBallot.voter5"].hash);
  const v = participant("voter5");
  const relayerHex = record.accounts.relayer.hex;
  const t = performance.now();
  const list = await encryptWasm(wasm, await fetchPublicKey(RELAYER_URL), 5, choice);
  const encryptMs = Math.round(performance.now() - t);
  const att = await (await fetch(RELAYER_URL + "/input", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ty: 5, list, user: relayerHex, app: record.tally }) })).json();
  assert(att.handle && att.proof, "input attestation failed: " + att.error);
  const digest = await pub.readContract({ address: record.tally, abi: abi("SecretTally"), functionName: "ballotDigest", args: [BigInt(record.poll.id), att.handle, v.sender.hex] });
  const onChain = await pub.readContract({ address: record.tally, abi: abi("SecretTally"), functionName: "walletBallotMessage", args: [BigInt(record.poll.id), att.handle, v.sender.hex] });
  const prefix = "qorechain-msg-v1|qorechain-diana|";
  const wire = new TextDecoder().decode(hexToBytes(onChain));
  assert(wire.startsWith(prefix) && wire.endsWith(digest));
  const text = wire.slice(prefix.length);
  const bytes = messagePqSignBytes("qorechain-diana", text);
  assert.equal(toHex(bytes), onChain, "the contract and QoreSign build different message bytes");
  const sig = mldsa87.sign(v.pq.secretKey, bytes);
  assert(pqVerify(v.pq.publicKey, bytes, sig));
  const env = { RELAYER_EVM_KEY: readSecret(path.join(dir, "relayer.evm")), RELAYER_MLDSA_SEED: readSecret(path.join(dir, "relayer.dsa")) };
  const out = await relayBallot(env, { tally: record.tally, poll: record.poll.id }, { voter: v.sender.hex, handle: att.handle, proof: att.proof, publicKey: toHex(v.pq.publicKey), signature: toHex(sig) });
  record.transactions["walletBallot.voter5"] = { ...out, ciphertextBytes: hexToBytes(list).length, encryptMs, signedText: text };
  put(recordPath, record);
  console.log("relayed", out.hash, "block", out.block, "ballots", out.ballots);
});
