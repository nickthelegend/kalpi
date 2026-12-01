// Kalpi end to end on the Fhish relayer: devchain (QoreChain's PQC precompiles), Fhish's coprocessor and
// three decryption nodes, real tfhe-rs, real ML-DSA-87, real ML-KEM-1024. Writes docs/proof/local-e2e.json.
//
//   node packages/node/src/e2e.mjs
//
// Five fresh voters each register an ML-DSA-87 key (devchain stand-in for MsgRegisterPQCKey) and a QoreSeal key, then
// cast a ballot encrypted with tfhe WASM (as the browser does) and signed with their ML-DSA-87 key. While voting is
// open nobody can decrypt a count; a second ballot from the same key is refused. At close the committee decrypts
// the counts (2 of 3); then every voter unseals their own ballot.
import fs from "node:fs";
import assert from "node:assert/strict";
import { createWinnerOnlyPoll, peekAttemptsRefused, readWinner, requestRunningCount } from "@kalpi/sdk";
import {spawnSync} from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, localRelayer, deployTally, abi } from "./local.mjs";
import { decodeEventLog, hexToBytes, parseEther, toHex } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { mldsa87 } from "@qorechain/pqc";
import { generateSealKeys } from "@qorechain/qoreseal";
import * as wasm from "node-tfhe";
import { clients, log } from "@fhish/node/src/lib.mjs";
if (!process.env.KALPI_RELAYER_READY) {
  const run = spawnSync(path.join(ROOT, "scripts/local.sh"), ["verify"], {stdio:"inherit"});
  process.exit(run.status ?? 1);
}
// The pinned SDK resolves Foundry ABIs relative to its source. Give it an
// app-owned runtime directory so a clean checkout never builds in vendor/.
fs.mkdirSync(path.join(ROOT, ".data"), {recursive:true});
const sdkRoot = fs.mkdtempSync(path.join(ROOT, ".data/sdk-"));
const sdkSource = path.join(sdkRoot, "packages/node/src");
fs.mkdirSync(sdkSource, {recursive:true});
fs.mkdirSync(path.join(sdkRoot,"packages/contracts"), {recursive:true});
fs.symlinkSync(path.join(ROOT,"packages/contracts/out"),path.join(sdkRoot,"packages/contracts/out"));
fs.symlinkSync(path.join(ROOT,"vendor/fhish/packages/node/node_modules"),path.join(sdkRoot,"packages/node/node_modules"));
for (const file of ["client.mjs","lib.mjs","shared.mjs"])
  fs.copyFileSync(path.join(ROOT,"vendor/fhish/packages/node/src",file),path.join(sdkSource,file));
process.on("exit", () => fs.rmSync(sdkRoot,{recursive:true,force:true}));
const { encryptWasm, fetchPublicKey, registerSealKey, submitInput, userDecrypt } = await import(pathToFileURL(path.join(sdkSource, "client.mjs")));


const winnerOnly = process.argv.includes("--winner-only");
const network = "local";
const RELAYER = "http://127.0.0.1:8701";
const NODES = [0, 1, 2].map((i) => `http://127.0.0.1:${8710 + i}`);
const T0 = Date.now();
const proof = { mode: winnerOnly ? "winner-only" : "full-count", what: "Kalpi end-to-end run on the Fhish relayer and local devchain", startedAt: new Date().toISOString(), steps: [] };
const step = (name, data = {}) => {
  proof.steps.push({ step: name, sec: +((Date.now() - T0) / 1000).toFixed(1), ...data });
  log("tally-e2e", name, data);
};
const waitFor = async (what, fn, ms = 180_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 500));
  }
};
try {
  const {dep, org, nodes} = await localRelayer();
  const before = await org.pub.request({method:"qore_devStats"});
  const T = {abi: abi("KalpiPoll")};
  let rc = await deployTally({dep, org});
  let hash;
  const tally = rc.contractAddress;
  step("KalpiPoll deployed on the Fhish relayer", { tally, executor: dep.executor, oracle: dep.oracle, gas: rc.gasUsed.toString() });
  const netKey = await fetchPublicKey(RELAYER);
  step("Fhish relayer up: coprocessor and 3 decryption nodes (2 of 3)");

  const pub = org.pub;
  const send = async (c, fn, args, value) => {
    const h = await c.wallet.writeContract({ address: tally, abi: T.abi, functionName: fn, args, value, gas: 12_000_000n });
    const r = await pub.waitForTransactionReceipt({ hash: h });
    if (r.status !== "success") throw new Error(`${fn} reverted (${h})`);
    return r;
  };
  const mine = (n) => pub.request({ method: "qore_devMine", params: [toHex(n)] });

  // voters: fresh accounts, funded by the deployer
  const choices = winnerOnly ? [2, 1, 0, 2, 1] : [0, 1, 0, 2, 1];
  const voters = [];
  for (let i = 0; i < choices.length; i++) {
    const c = clients(network, generatePrivateKey());
    hash = await org.wallet.sendTransaction({ to: c.account.address, value: parseEther("5") });
    await pub.waitForTransactionReceipt({ hash });
    const mldsa = mldsa87.keygen();
    const pop = mldsa87.sign(mldsa.secretKey, new TextEncoder().encode(`qorechain-pqc-register|98000|${c.account.address.toLowerCase()}`));
    await pub.request({ method: "qore_devRegisterPqcKey", params: [c.account.address, toHex(mldsa.publicKey), toHex(pop)] });
    const sealKeys = generateSealKeys();
    await registerSealKey({ pub, wallet: c.wallet, dep, sealKeys, mldsa });
    voters.push({ ...c, mldsa, sealKeys, choice: choices[i] });
  }
  step("5 voters: each with an ML-DSA-87 key registered on chain and a QoreSeal key bound to it");

  const labels = ["ML-KEM wallet recovery", "Scoped EVM windows by default", "PQ light client checkpoints"];
  const create = createWinnerOnlyPoll(tally, "Which QoreChain upgrade should ship first?", labels, 60n);
  rc = await send(org, winnerOnly ? create.functionName : "createElection", create.args);
  const openingBlock = rc.blockNumber;
  const created = rc.logs.map((l) => { try { return decodeEventLog({ abi: T.abi, ...l }); } catch { return null; } }).find((e) => e?.eventName === "ElectionCreated");
  const id = created.args.id;
  step("election created: 3 options, closes in 60 blocks", { id: id.toString(), closesAt: Number(created.args.closesAt), gas: rc.gasUsed.toString() });

  const castOne = async (v) => {
    const t = Date.now();
    const list = await encryptWasm(wasm, netKey, 5, BigInt(v.choice));
    const encMs = Date.now() - t;
    const inp = await submitInput(RELAYER, { ty: 5, list, user: v.account.address, app: tally });
    const digest = await pub.readContract({ address: tally, abi: T.abi, functionName: "ballotDigest", args: [id, inp.handle, v.account.address] });
    const sig = toHex(mldsa87.sign(v.mldsa.secretKey, hexToBytes(digest)));
    return { inp, sig, encMs, bytes: (list.length - 2) / 2 };
  };
  const ballots = [];
  for (const v of voters) {
    const b = await castOne(v);
    rc = await send(v, "vote", [id, b.inp.handle, b.inp.proof, toHex(v.mldsa.publicKey), b.sig]);
    ballots.push({ voter: v.account.address, gas: rc.gasUsed.toString(), encryptMs: b.encMs, ciphertextBytes: b.bytes });
  }
  step("5 ballots cast: encrypted with tfhe WASM, signed with each voter's ML-DSA-87 key", { ballots });

  // nobody can read a running count, not even the organiser
  const tallies = await pub.readContract({ address: tally, abi: T.abi, functionName: "tallies", args: [id] });
  const refusals = {};
  for (const [label, fn, who] of [["organiser asks to decrypt a running count", "requestUserDecryption", org], ["anyone asks for a public decryption of a running count", "requestDecryption", org]]) {
    try {
      await pub.simulateContract({ account: who.account, address: dep.oracle, abi: abi("FhishDecryptionOracle"), functionName: fn, args: fn === "requestDecryption" ? [tallies[0], "0x00000000"] : [tallies[0]] });
      throw new Error(`${label}: allowed`);
    } catch (e) {
      if (e.message.endsWith("allowed")) throw e;
      refusals[label] = e.cause?.data?.errorName ?? e.shortMessage;
    }
  }
  const again = await castOne(voters[0]);
  try {
    await pub.simulateContract({ account: voters[0].account, address: tally, abi: T.abi, functionName: "vote", args: [id, again.inp.handle, again.inp.proof, toHex(voters[0].mldsa.publicKey), again.sig] });
    throw new Error("double vote allowed");
  } catch (e) {
    if (e.message === "double vote allowed") throw e;
    refusals["the same ML-DSA-87 key votes again"] = e.cause?.data?.errorName ?? e.shortMessage;
  }
  step("while voting is open the counts stay sealed, and a key votes once", { refusals });
  if (JSON.stringify(Object.values(refusals)) !== JSON.stringify(["NotAllowed", "NotPubliclyDecryptable", "AlreadyVoted"])) throw new Error(`unexpected refusal reasons: ${JSON.stringify(refusals)}`);

  const attempt = requestRunningCount(tally, id, 0);
  const denied = await send(org, attempt.functionName, attempt.args);
  const peeks = await peekAttemptsRefused(pub, { address: tally, id, fromBlock: openingBlock, toBlock: denied.blockNumber });
  assert.equal(peeks.count, 1);
  assert.equal(peeks.events[0].transactionHash, denied.transactionHash);
  step("one mined public count refusal", { count: peeks.count, tx: denied.transactionHash });

  // close and count
  const closesAt = Number(created.args.closesAt);
  const head = Number(await pub.getBlockNumber());
  if (head < closesAt) await mine(closesAt - head);
  rc = await send(org, "close", [id]);
  const oracleAbi = abi("FhishDecryptionOracle");
  const requested = rc.logs.filter(l => l.address.toLowerCase() === dep.oracle.toLowerCase())
    .map(l => decodeEventLog({ abi: oracleAbi, ...l })).filter(e => e.eventName === "DecryptionRequested");
  assert.equal(requested.length, winnerOnly ? 1 : labels.length);
  step("poll closed", { requests: requested.length, tx: rc.transactionHash });
  await waitFor("all ops in a batch", async () => {
    const seq = await pub.readContract({ address: dep.executor, abi: abi("FhishExecutor"), functionName: "seq" });
    const next = await pub.readContract({ address: dep.settlement, abi: abi("FhishSettlement"), functionName: "nextSeq" });
    return next > seq;
  });
  await mine(Number(dep.params.challengeWindow) + 1);
  const election = await waitFor("the result", async () => {
    const e = await pub.readContract({ address: tally, abi: T.abi, functionName: "election", args: [id] });
    return e.finalised ? e : null;
  });
  const results = (await pub.readContract({ address: tally, abi: T.abi, functionName: "results", args: [id] })).map(Number);
  if (winnerOnly) {
    assert.deepEqual(results, []);
    const { winner } = await readWinner(pub, tally, id);
    assert.deepEqual(winner, { index: 1, label: labels[1] });
    const request = requested[0].args;
    const receipt = await pub.readContract({ address: dep.oracle, abi: oracleAbi, functionName: "receipts", args: [request.id] });
    assert.equal(receipt[0], request.handle);
    assert.equal(receipt[1], BigInt(winner.index));
    const signers = [0,1,2].filter(i => (receipt[5] >> BigInt(i)) & 1n);
    assert(signers.length >= 2);
    for (const handle of tallies) {
      assert.equal(await pub.readContract({ address: dep.executor, abi: abi("FhishExecutor"), functionName: "publicDecryptable", args: [handle] }), false);
    }
    step("committee settled only the winning index", { winner, ballots: Number(election.ballots), handle: request.handle, signers, receiptHash: receipt[7] });
  } else {
    const counted = await pub.getContractEvents({address:tally, abi:T.abi, eventName:"Counted", args:{id}, fromBlock:rc.blockNumber, toBlock:"latest", strict:true});
    const requests = new Map(counted.map(l => [l.args.requestId, l.args.option]));
    const settled = (await pub.getContractEvents({address:dep.oracle, abi:abi("FhishDecryptionOracle"), eventName:"DecryptionSettled", fromBlock:rc.blockNumber, toBlock:"latest", strict:true})).filter(l => requests.has(l.args.id));
    if (settled.length !== results.length || settled.some(l => [0n,1n,2n].filter(i => (l.args.signers >> i) & 1n).length < 2))
      throw new Error("Each count needs a distinct settlement receipt with a signing quorum");
    step("result settled: each count decrypted by 2 of 3 nodes and verified on chain", {
      results, ballots: Number(election.ballots), receipts: settled.map((l) => ({ option: requests.get(l.args.id), tx: l.transactionHash, block: Number(l.blockNumber), request: l.args.id.toString(), value: l.args.plaintext.toString(), signers: [0, 1, 2].filter((j) => (l.args.signers >> BigInt(j)) & 1n), receiptHash: l.args.receiptHash })),
    });
    if (JSON.stringify(results) !== JSON.stringify([2, 2, 1])) throw new Error(`results ${results}, want 2,2,1`);

    // every voter unseals their own ballot (ML-KEM-1024)
    const receipts = [];
    for (const v of voters) {
      const h = await pub.readContract({ address: tally, abi: T.abi, functionName: "ballotOf", args: [id, v.account.address] });
      const r = await userDecrypt({ network, pub, wallet: v.wallet, dep, handle: h, sealKeys: v.sealKeys, nodeUrls: NODES, committeeKeyHashes: nodes.map((n) => n.mldsaKeyHash) });
      receipts.push({ voter: v.account.address.slice(0, 10), voted: v.choice, unsealed: Number(r.value), nodes: r.nodes });
      if (Number(r.value) !== v.choice) throw new Error(`voter ${v.account.address} unsealed ${r.value}, voted ${v.choice}`);
    }
    step("every voter unseals their own ballot, sealed to their ML-KEM-1024 key", { receipts });
  }
  const st = await pub.request({ method: "qore_devStats" });
  proof.devchainDelta = Object.fromEntries(Object.entries(st).map(([key, value]) => [key, value - before[key]]));
  proof.result = "pass";
  step("done");
} catch (e) {
  proof.result = "fail";
  proof.error = e.shortMessage ?? e.name;
  log("tally-e2e", "FAILED", { error: e.shortMessage ?? e.message.split("\n")[0] });
  process.exitCode = 1;
} finally {
  proof.seconds = +((Date.now() - T0) / 1000).toFixed(1);
  fs.mkdirSync(path.join(ROOT, "docs", "proof"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "docs", "proof", winnerOnly ? "local-winner.json" : "local-e2e.json"), JSON.stringify(proof, (_, v) => (typeof v === "bigint" ? v.toString() : v), 1));
  setTimeout(() => process.exit(), 500);
}
