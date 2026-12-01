// Operator entry point. All broadcasts are journaled by hash. Only the organiser submits EVM transactions.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import { formatEther, hexToBytes, keccak256, parseEther, parseEventLogs, toHex } from "viem";
import { parseAddress } from "@qorechain/qoresign";
import { mldsa87 } from "@qorechain/pqc";
import * as wasm from "node-tfhe";
import { createWinnerOnlyPoll, peekAttemptsRefused, readWinner, requestRunningCount } from "@kalpi/sdk";
import { field, message, signerFor, windowMessage } from "./native.mjs";
import { ROOT, abi, artifact, dep, dir, evm, evmReceipt, native, participant, preflight, pub, put, read, roles, run, sleep, upstream } from "./session.mjs";

const file = path.join(ROOT, "docs/proof/diana-winner.json");
const record = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {
  network: "qorechain-diana", chainId: 9800, transactions: {}, maximumQor: "3",
};
const save = () => put(file, record);
const allocation = 1450000n; // micro-QOR to the existing registered organiser
const unit = 10n ** 12n;
const cap = parseEther("3");
function feesPaid() {
  return Object.values(record.transactions).reduce((sum, tx) =>
    sum + (tx.feeQor ? parseEther(tx.feeQor) : BigInt(tx.feeUqor ?? 0) * unit), 0n);
}
function checkFee(next) {
  const workerFunds = (record.workerFunding ?? []).reduce((sum, w) => sum + BigInt(w.uqor) * unit, 0n);
  assert(feesPaid() + workerFunds + next <= cap, "3 QOR execution budget would be exceeded");
}
const journal = { transactions: record.transactions, save, checkFee };
const gateway = "https://fhish-api.201-18-198-162.sslip.io";
const title = "Which reading programme should open first?";
const labels = ["Book exchange", "Story hour", "Local history"];
const wallet = (name, who, call) => evm(name, who, call, journal);
async function scope(name, org, targets) {
  return native(name, org, [windowMessage(org, targets, targets.length ? 10 : 1, 2000, 1750000)],
    "hybrid", (fee) => checkFee(fee * unit), journal);
}
async function events(tx, address, contract, eventName) {
  const receipt = await pub.getTransactionReceipt({ hash: tx.hash });
  return parseEventLogs({ abi: abi(contract), eventName, strict: true,
    logs: receipt.logs.filter((l) => l.address.toLowerCase() === address.toLowerCase()) });
}

run(async () => {
  await preflight();
  if (record.status === "pass") return console.log("Already verified", record.settlement.explorer);
  const org = participant("organiser");
  const status = async (route) => {
    const response = await fetch(gateway + route + "/status", { signal: AbortSignal.timeout(12000) });
    assert(response.ok, "Diana gateway unavailable " + response.status);
    return response.json();
  };
  const cp = await status("");
  assert.equal(cp.executor.toLowerCase(), dep.executor.toLowerCase());
  assert.equal(cp.inputProofScheme, "fhish-tfhe-zkv2-1");
  assert.equal(cp.inputProofScheme, dep.inputProofScheme);
  assert.equal(cp.inputKeyHash, dep.inputKeyHash);
  assert.equal(cp.inputCrsHash, dep.inputCrsHash);
  assert.equal(cp.mldsaKeyHash, await read(dep.executor, "FhishExecutor", "coprocessorKeyHash"));
  const nodes = await Promise.allSettled([0,1,2].map(async i => {
    const n = await status("/node" + i);
    assert(n.node === i && n.network === "diana");
    assert.equal(keccak256(n.mldsaPublicKey), await read(dep.committee, "FhishCommittee", "nodeKeyHash", [BigInt(i)]));
    return i;
  }));
  assert(nodes.filter(n => n.status === "fulfilled").length >= 2, "Need two Diana committee members");
  // The hosted gateway requires the newer Fhish client's domain-bound ZK input proof.
  const { inputEncryptor, submitInput } = await import(pathToFileURL(path.join(upstream, "packages/node/src/client.mjs")));
  const encrypt = await inputEncryptor(wasm, gateway, dep);
  if (!record.transactions.funding?.block) {
    const key = fs.readFileSync(path.join(upstream, ".env"), "utf8").match(/^FHISH_DEPLOYER_KEY=(0x[0-9a-fA-F]{64})\s*$/m)?.[1];
    assert(key, "Missing Fhish deployer key");
    const payer = signerFor(key, path.join(upstream, ".data/diana/keys/accounts/deployer.mldsa.seed"));
    assert.equal(payer.sender.hex.toLowerCase(), dep.deployer.toLowerCase());
    await native("funding", payer, [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: message(
      field(1, payer.sender.bech32), field(2, org.sender.bech32),
      field(3, message(field(1, "uqor"), field(2, String(allocation))))) }], "hybrid", (fee) => {
      assert((allocation + fee) * unit <= cap, "Sponsor allocation exceeds 3 QOR");
      checkFee(fee * unit);
    }, journal);
  }
  record.sponsor = { address: dep.deployer, recipient: org.sender.hex, allocationQor: formatEther(allocation * unit),
    debitQor: formatEther((allocation + BigInt(record.transactions.funding.feeUqor)) * unit) };
  await scope("creationWindow", org, []);
  const contract = artifact("KalpiPoll");
  const deployment = await wallet("deploy", org, { abi: contract.abi, bytecode: contract.bytecode.object, args: [dep.executor, dep.oracle] });
  const address = deployment.contractAddress;
  record.contract = address;
  record.creationBytecodeHash = keccak256(contract.bytecode.object);
  record.constructorArguments = [dep.executor, dep.oracle];
  record.runtimeCodeHash = keccak256(await pub.getCode({ address }));
  record.executor = dep.executor;
  record.oracle = dep.oracle;
  assert.equal((await read(address, "KalpiPoll", "oracle")).toLowerCase(), dep.oracle);
  assert.equal((await read(address, "KalpiPoll", "fhishExecutor")).toLowerCase(), dep.executor);
  save();
  await scope("pollWindow", org, [address]);
  const call = (functionName, args) => ({ address, abi: contract.abi, functionName, args });
  const created = await wallet("create", org, createWinnerOnlyPoll(address, title, labels, 120n));
  const [opening] = await events(created, address, "KalpiPoll", "ElectionCreated");
  const { id, closesAt } = opening.args;
  record.poll = { id, title, labels, closesAt, tieRule: "lowest index" };
  save();
  const privateFile = path.join(dir, "winner-" + address + "-" + id + ".choices");
  if (!fs.existsSync(privateFile)) {
    assert(!record.transactions.voter1, "Missing original private ballots");
    fs.writeFileSync(privateFile, JSON.stringify(roles.slice(1).map(() => randomInt(labels.length))), { flag: "wx", mode: 0o600 });
  }
  const choices = JSON.parse(fs.readFileSync(privateFile));
  for (const [i, role] of roles.slice(1).entries()) {
    const voter = participant(role);
    if (!record.transactions[role]) {
      const list = await encrypt(5, BigInt(choices[i]), org.sender.hex, address);
      const input = await submitInput(gateway, { ty: 5, list, user: org.sender.hex, app: address });
      const bytes = await read(address, "KalpiPoll", "walletBallotMessage", [id, input.handle, voter.sender.hex]);
      const signature = mldsa87.sign(voter.pq.secretKey, hexToBytes(bytes));
      await wallet(role, org, call("voteSigned", [id, voter.sender.hex, input.handle, input.proof, toHex(voter.pq.publicKey), toHex(signature)]));
    } else await wallet(role, org, {});
    const [cast] = await events(record.transactions[role], address, "KalpiPoll", "BallotCast");
    assert(cast.args.id === id && cast.args.voter.toLowerCase() === voter.sender.hex.toLowerCase());
  }
  assert.equal((await read(address, "KalpiPoll", "election", [id])).ballots, 5n);
  const peek = await wallet("peek", org, requestRunningCount(address, id, 0));
  const refusals = await peekAttemptsRefused(pub, { address, id, fromBlock: BigInt(created.block), toBlock: BigInt(peek.block) });
  assert(refusals.events.some(e => e.transactionHash === peek.hash));
  record.refusalsAtBlock = { count: refusals.count, block: refusals.toBlock };
  save();
  while (await pub.getBlockNumber() < closesAt) await sleep(2500);
  const closed = await wallet("close", org, call("close", [id]));
  const requests = await events(closed, dep.oracle, "FhishDecryptionOracle", "DecryptionRequested");
  assert.equal(requests.length, 1);
  const request = requests[0].args;
  assert.equal(request.requester.toLowerCase(), address.toLowerCase());
  record.request = { id: request.id, handle: request.handle };
  save();
  // The workers must be able to reserve their full gas limit at maxFeePerGas before broadcasting.
  // Top up only the pinned coprocessor and the designated fulfilment node from the organiser's allocation.
  if (!record.workerFunding) {
    const { maxFeePerGas } = await pub.estimateFeesPerGas();
    const next = await read(dep.settlement, "FhishSettlement", "nextSeq");
    const seq = await read(dep.executor, "FhishExecutor", "producedBy", [request.handle]);
    const pending = next <= seq ? seq - next + 1n : 0n;
    const workers = [[dep.roles.coprocessor, pending ? 3000000n + 12000n * pending : 0n],
      [dep.roles["node" + (request.id % 3n)], 3000000n]];
    const funds = [];
    for (const [address, gas] of workers) {
      const balance = await pub.getBalance({ address });
      const deficit = gas * maxFeePerGas - balance;
      if (deficit > 0n) funds.push({ address, uqor: String((deficit + unit - 1n) / unit + 1000n) });
    }
    record.workerFunding = funds;
    checkFee(0n);
    save();
  }
  if (record.workerFunding.length) {
    const messages = record.workerFunding.map(({ address, uqor }) => ({
      typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: message(field(1, org.sender.bech32),
        field(2, parseAddress(address).bech32), field(3, message(field(1, "uqor"), field(2, uqor)))),
    }));
    await native("workerGas", org, messages, "hybrid", fee => checkFee(fee * unit), journal);
  }
  const deadline = Date.now() + 12 * 60_000;
  let snapshot;
  while (!(snapshot = await readWinner(pub, address, id)).finalised) {
    assert(Date.now() < deadline, "Awaiting committee settlement");
    await sleep(4000);
  }
  const counts = labels.map((_, i) => choices.filter(c => c === i).length);
  assert.equal(snapshot.winner.index, counts.indexOf(Math.max(...counts)));
  assert.deepEqual(await read(address, "KalpiPoll", "results", [id]), []);
  const countsHandles = await read(address, "KalpiPoll", "tallies", [id]);
  for (const h of countsHandles) assert.equal(await read(dep.executor, "FhishExecutor", "publicDecryptable", [h]), false);
  const receipt = await read(dep.oracle, "FhishDecryptionOracle", "receipts", [request.id]);
  assert.equal(receipt[0], request.handle);
  assert.equal(Number(receipt[1]), snapshot.winner.index);
  const signers = [0,1,2].filter(i => (receipt[5] >> BigInt(i)) & 1n);
  assert(signers.length >= 2);
  const [event] = await pub.getContractEvents({ address, abi: contract.abi, eventName: "WinnerRevealed", args: { id, requestId: request.id },
    fromBlock: receipt[6], toBlock: receipt[6], strict: true });
  record.settlement = { ...await evmReceipt(event.transactionHash), signers, receiptHash: receipt[7] };
  record.winner = snapshot.winner;
  record.countHandles = countsHandles;
  record.operatorFeesIncludingFundingFeeQor = formatEther(feesPaid());
  record.status = "pass";
  save();
  console.log("Winner", record.winner.label, record.settlement.explorer);
});
