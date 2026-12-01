// Secret Tally v2 on qorechain-diana: the contract with voteSigned (ballots signed in the voter's own QoreX wallet),
// a dedicated relayer account, and an open judges' poll. Idempotent: every step is recorded by name in
// docs/proof/diana-v2.json and skipped once it has a block. Keys stay in .data/diana-election (mode 600), never printed.
//
//   node packages/node/src/diana/v2.mjs            provision, deploy, open the poll and the relayer window
//   node packages/node/src/diana/v2.mjs window     reopen the relayer's EVM window (used when it expires)
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { encodeDeployData, encodeFunctionData, formatEther, keccak256, parseEther, parseEventLogs } from "viem";
import { generatePrivateKey } from "viem/accounts";
import { buildRegisterPqKeyMessage } from "@qorechain/qoresign";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { clients, readSecret } from "@fhish/node/src/lib.mjs";
import { field, message, nativeReceipt, sendNative, signerFor, windowMessage } from "./native.mjs";
import { ROOT, abi, artifact, dep, dir, evmReceipt, get, participant, preflight, pub, put, run } from "./session.mjs";

const recordPath = path.join(ROOT, "docs/proof/diana-v2.json");
const record = fs.existsSync(recordPath)
  ? JSON.parse(fs.readFileSync(recordPath))
  : { network: "qorechain-diana", chainId: 9800, purpose: "Secret Tally v2: QoreX wallet ballots relayed by voteSigned, judges' poll", transactions: {} };
const save = () => put(recordPath, record);
const REST = "https://api-testnet.qore.host";

export const POLL = {
  title: "Which post-quantum guarantee should every QoreChain dApp ship first?",
  labels: ["Counts nobody can read early (FHE)", "ML-DSA-87 signatures on every action", "Receipts only the user can open (ML-KEM)"],
  // about 14 days at 1.46 s per block: closes during the jury's scoring window (6 to 15 December 2026)
  durationBlocks: 830_000n,
};
const RELAYER_WINDOW = { txs: 60, blocks: 17_280, allowanceUqor: 2_000_000 };

function relayerIdentity() {
  const prefix = path.join(dir, "relayer");
  for (const [ext, make] of [[".evm", generatePrivateKey], [".dsa", () => randomBytes(32).toString("hex")]]) {
    if (!fs.existsSync(prefix + ext)) fs.writeFileSync(prefix + ext, make(), { flag: "wx", mode: 0o600 });
  }
  const eth = readSecret(prefix + ".evm");
  return { ...clients("diana", eth), ...signerFor(eth, prefix + ".dsa") };
}

async function nativeStep(name, signer, messages, mode = "hybrid", guard = (fee) => assert(fee < 200000n)) {
  const old = record.transactions[name];
  if (old?.block) return old;
  const receipt = old
    ? await nativeReceipt(old.hash, mode)
    : await sendNative(signer, messages, mode, (hash) => { record.transactions[name] = { hash }; save(); }, guard);
  record.transactions[name] = receipt;
  save();
  console.log(name, receipt.hash, receipt.block);
  return receipt;
}

async function evmStep(name, who, call) {
  let entry = record.transactions[name];
  if (!entry) {
    const data = call.bytecode ? encodeDeployData(call) : encodeFunctionData(call);
    const gasPrice = await pub.getGasPrice();
    assert(gasPrice <= 150000000000n);
    const args = { to: call.address, data, gasPrice, type: "legacy" };
    const estimate = await pub.estimateGas({ ...args, account: who.account });
    const gas = (estimate * 115n) / 100n + 5000n;
    assert(gas * gasPrice <= parseEther("0.5"), "EVM fee ceiling");
    const prepared = await who.wallet.prepareTransactionRequest({ ...args, gas });
    const signed = await who.account.signTransaction(prepared);
    const hash = keccak256(signed);
    entry = record.transactions[name] = { hash };
    save();
    assert.equal(await who.wallet.sendRawTransaction({ serializedTransaction: signed }), hash);
  }
  if (!entry.block) {
    entry = record.transactions[name] = await evmReceipt(entry.hash);
    save();
    console.log(name, entry.hash, entry.block);
  }
  return entry;
}

export async function openRelayerWindow(relayer, tally, name) {
  return nativeStep(name, relayer, [windowMessage(relayer, [tally], RELAYER_WINDOW.txs, RELAYER_WINDOW.blocks, RELAYER_WINDOW.allowanceUqor)]);
}

run(async () => {
  await preflight();
  const org = participant("organiser");
  const relayer = relayerIdentity();
  record.accounts ??= {};
  record.accounts.organiser = org.sender.hex;
  record.accounts.relayer = { hex: relayer.sender.hex, native: relayer.sender.bech32 };
  save();

  if (process.argv[2] === "window") {
    assert(record.tally, "Deploy v2 first");
    const w = await get("/qorechain/pqc/v1/evm_window/" + relayer.sender.bech32);
    await openRelayerWindow(relayer, record.tally, "relayer.window." + (w.found ? w.expiry_height : "first"));
    return;
  }

  // 1. fund the relayer from the four voters' unused allocations (0.55 test QOR each), native and hybrid-signed
  for (const r of ["voter1", "voter2", "voter3", "voter4"]) {
    const v = participant(r);
    await nativeStep("fund.relayer." + r, v, [{
      typeUrl: "/cosmos.bank.v1beta1.MsgSend",
      value: message(field(1, v.sender.bech32), field(2, relayer.sender.bech32), field(3, message(field(1, "uqor"), field(2, "550000")))),
    }]);
  }
  // 2. the relayer registers its own ML-DSA-87 key (proof of possession), as every EVM sender on QoreChain must
  await nativeStep("relayer.registerMLDSA", relayer, [
    buildRegisterPqKeyMessage({ chainId: "qorechain-diana", account: relayer.sender.bech32, pqKey: relayer.pq, classicalPublicKey: relayer.classical.publicKey }),
  ], "classicalOnly");
  const k = await fetchPqKeyStatus({ rest: REST, address: relayer.sender.bech32 });
  assert(k.registered && k.possessionProven && Buffer.from(k.publicKey).equals(relayer.pq.publicKey), "relayer key not registered");

  // 3. deploy v2 from the organiser through a one-transaction unscoped window
  await nativeStep("organiser.creationWindow.v2", org, [windowMessage(org, [], 1, 240, 800000)]);
  const contract = artifact("SecretTally");
  const deploy = await evmStep("deploy.v2", org, { abi: contract.abi, bytecode: contract.bytecode.object, args: [dep.executor, dep.oracle] });
  const tally = deploy.contractAddress;
  assert.equal((await pub.readContract({ address: tally, abi: contract.abi, functionName: "nativeChainId" })), "qorechain-diana");
  Object.assign(record, {
    tally,
    runtimeCodeHash: keccak256(await pub.getCode({ address: tally })),
    creationBytecodeHash: keccak256(contract.bytecode.object),
    constructorArguments: [dep.executor, dep.oracle],
  });
  save();

  // 4. open the judges' poll through a window scoped to the new contract
  await nativeStep("organiser.scope.v2", org, [windowMessage(org, [tally], 3, 3200, 500000)]);
  const created = await evmStep("createElection.v2", org, {
    address: tally, abi: contract.abi, functionName: "createElection", args: [POLL.title, POLL.labels, POLL.durationBlocks],
  });
  if (!record.poll) {
    const rc = await pub.getTransactionReceipt({ hash: created.hash });
    const [ev] = parseEventLogs({ abi: contract.abi, eventName: "ElectionCreated", logs: rc.logs });
    record.poll = { id: String(ev.args.id), title: POLL.title, labels: POLL.labels, closesAt: Number(ev.args.closesAt), create: created };
    save();
  }

  // 5. the relayer's window: only calls to the new contract, at most 60 ballots, at most 2 test QOR in fees
  const w = await get("/qorechain/pqc/v1/evm_window/" + relayer.sender.bech32);
  if (!w.found || !w.live) await openRelayerWindow(relayer, tally, "relayer.window.first");
  const after = await get("/qorechain/pqc/v1/evm_window/" + relayer.sender.bech32);
  assert(after.live && after.allowed_targets.map((t) => t.toLowerCase()).includes(tally.toLowerCase()));
  record.relayerWindow = { expiryBlock: Number(after.expiry_height), maxTxs: Number(after.max_txs), maxValueUqor: after.max_value };
  record.balances = {
    organiser: formatEther(await pub.getBalance({ address: org.sender.hex })),
    relayer: formatEther(await pub.getBalance({ address: relayer.sender.hex })),
  };
  save();
  console.log("v2", tally, "poll", record.poll.id, "relayer", relayer.sender.hex);
});
