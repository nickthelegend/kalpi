// Replay the winner-only transcript using public Diana endpoints and the checked-in ABI.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createPublicClient, encodeAbiParameters, encodeDeployData, http, keccak256, parseAbi, parseEther, parseEventLogs, toFunctionSelector } from "viem";
import { parseAddress } from "@qorechain/qoresign";
import { peekAttemptsRefused, readWinner } from "@kalpi/sdk";

const proof = JSON.parse(fs.readFileSync(new URL("../../../../docs/proof/diana-winner.json", import.meta.url)));
const client = createPublicClient({ transport: http("https://evm-testnet.qore.host") });
const abi = parseAbi([
  "event ElectionCreated(uint256 indexed id,address indexed organiser,string title,uint8 options,uint64 closesAt)",
  "event WinnerOnlyElection(uint256 indexed id)",
  "event BallotCast(uint256 indexed id,address indexed voter,bytes32 nullifier,bytes32 ballot)",
  "event MadePubliclyDecryptable(bytes32 indexed handle,address indexed by)",
  "event DecryptionRequested(uint256 indexed id,bytes32 indexed handle,address indexed requester,bytes4 callback)",
  "event WinnerRevealed(uint256 indexed id,uint8 winner,uint256 indexed requestId)",
  "function oracle() view returns (address)",
  "function fhishExecutor() view returns (address)",
  "function receipts(uint256) view returns (bytes32,uint64,bytes32,uint64,uint64,uint256,uint64,bytes32)",
  "function labels(uint256) view returns (string[])",
  "function results(uint256) view returns (uint64[])",
  "function tallies(uint256) view returns (bytes32[])",
  "function publicDecryptable(bytes32) view returns (bool)",
]);
const address = proof.contract;
const id = BigInt(proof.poll.id);
const read = (address, functionName, args = []) => client.readContract({ abi, address, functionName, args });
assert.equal(await client.getChainId(), 9800);
assert.equal(keccak256(await client.getCode({ address })), proof.runtimeCodeHash);
assert.equal((await read(address, "fhishExecutor")).toLowerCase(), proof.executor.toLowerCase());
assert.equal((await read(address, "oracle")).toLowerCase(), proof.oracle.toLowerCase());
const deployment = await client.getTransaction({ hash: proof.transactions.deploy.hash });
const args = [proof.executor, proof.oracle];
assert.deepEqual(proof.constructorArguments, args);
const constructorSuffix = encodeAbiParameters([{ type: "address" }, { type: "address" }], args).slice(2);
assert(deployment.to === null && deployment.input.endsWith(constructorSuffix));
assert.equal(keccak256(deployment.input.slice(0, -constructorSuffix.length)), proof.creationBytecodeHash);
if (process.argv.includes("--check-build")) {
  const build = JSON.parse(fs.readFileSync(new URL("../../../../packages/contracts/out/KalpiPoll.sol/KalpiPoll.json", import.meta.url)));
  assert.equal(encodeDeployData({ abi: build.abi, bytecode: build.bytecode.object, args }), deployment.input);
}
const logs = async (tx, emitter, eventName) => {
  const r = await client.getTransactionReceipt({ hash: tx.hash });
  return parseEventLogs({ abi, eventName, strict: true, logs: r.logs.filter(l => l.address.toLowerCase() === emitter.toLowerCase()) });
};
let operatorFees = 0n;
for (const [name, tx] of [...Object.entries(proof.transactions), ["settlement", proof.settlement]]) {
  const hash = tx.nativeHash ?? tx.hash;
  const response = await fetch("https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/" + hash);
  assert(response.ok);
  const native = await response.json();
  assert.equal(Number(native.tx_response.code), 0);
  assert.equal(native.tx_response.txhash, hash);
  assert.equal(Number(native.tx_response.height), tx.block);
  assert.equal(tx.explorer, "https://explore.qore.network/tx/" + hash);
  if (tx.nativeHash) {
    const rc = await client.getTransactionReceipt({ hash: tx.hash });
    assert(rc.status === "success" && rc.blockNumber === BigInt(tx.block));
    assert.equal(rc.gasUsed * rc.effectiveGasPrice, parseEther(tx.feeQor));
    if (name !== "settlement") operatorFees += parseEther(tx.feeQor);
  } else {
    const [fee] = native.tx.auth_info.fee.amount;
    assert.equal(fee.denom, "uqor");
    assert.equal(fee.amount, tx.feeUqor);
    operatorFees += BigInt(fee.amount) * 10n ** 12n;
    if (name === "funding") {
      assert.equal(native.tx.body.messages.length, 1);
      const [send] = native.tx.body.messages;
      assert.equal(send["@type"], "/cosmos.bank.v1beta1.MsgSend");
      assert.equal(parseAddress(send.from_address).hex.toLowerCase(), proof.sponsor.address.toLowerCase());
      assert.equal(parseAddress(send.to_address).hex.toLowerCase(), proof.sponsor.recipient.toLowerCase());
      assert.equal(send.amount[0].denom, "uqor");
      const allocation = BigInt(send.amount[0].amount) * 10n ** 12n;
      assert.equal(allocation, parseEther(proof.sponsor.allocationQor));
      assert.equal(allocation + BigInt(fee.amount) * 10n ** 12n, parseEther(proof.sponsor.debitQor));
    }
    if (name === "workerGas") {
      assert.deepEqual(native.tx.body.messages.map(m => ({
        address: parseAddress(m.to_address).hex.toLowerCase(), uqor: m.amount[0].amount,
      })), proof.workerFunding.map(w => ({ ...w, address: w.address.toLowerCase() })));
      for (const m of native.tx.body.messages) {
        assert.equal(m["@type"], "/cosmos.bank.v1beta1.MsgSend");
        assert.equal(m.amount[0].denom, "uqor");
        assert.equal(parseAddress(m.from_address).hex.toLowerCase(), proof.sponsor.recipient.toLowerCase());
      }
    }
  }
}
assert.equal(operatorFees, parseEther(proof.operatorFeesIncludingFundingFeeQor));
assert(parseEther(proof.sponsor.debitQor) <= parseEther("3"));
assert(operatorFees + proof.workerFunding.reduce((sum, w) => sum + BigInt(w.uqor) * 10n ** 12n, 0n) <= parseEther("3"));
const { create, close, peek } = proof.transactions;
const [created] = await logs(create, address, "ElectionCreated");
assert(created.args.title === proof.poll.title && created.args.id === id && created.args.closesAt === BigInt(proof.poll.closesAt));
assert.equal((await logs(create, address, "WinnerOnlyElection"))[0].args.id, id);
assert.deepEqual(await read(address, "labels", [id]), proof.poll.labels);
assert.equal(created.args.options, proof.poll.labels.length);
assert(BigInt(close.block) >= created.args.closesAt);
const fromBlock = BigInt(create.block);
const toBlock = BigInt(proof.settlement.block);
const range = { abi, fromBlock, toBlock, strict: true };
const ballots = await client.getContractEvents({ ...range, address, eventName: "BallotCast", args: { id } });
assert.equal(ballots.length, 5);
assert.equal(new Set(ballots.map(l => l.args.nullifier)).size, 5);
assert.deepEqual(ballots.map(l => l.transactionHash), [1,2,3,4,5].map(i => proof.transactions["voter" + i].hash));
const tallyHandles = await read(address, "tallies", [id]);
assert.deepEqual(tallyHandles, proof.countHandles);
for (const h of tallyHandles) assert.equal(await read(proof.executor, "publicDecryptable", [h]), false);
assert.deepEqual(await read(address, "results", [id]), []);
const marks = await client.getContractEvents({ ...range, address: proof.executor, eventName: "MadePubliclyDecryptable", args: { by: address } });
assert.deepEqual(marks.map(l => l.args.handle), [proof.request.handle]);
const requests = await client.getContractEvents({ ...range, address: proof.oracle, eventName: "DecryptionRequested", args: { requester: address } });
assert.equal(requests.length, 1);
assert.equal(requests[0].transactionHash, close.hash);
assert.equal(requests[0].args.handle, proof.request.handle);
assert.equal(requests[0].args.id, BigInt(proof.request.id));
assert.equal(requests[0].args.callback, toFunctionSelector("onWinner(uint256,uint64)"));
const receipt = await read(proof.oracle, "receipts", [requests[0].args.id]);
assert.equal(receipt[0], proof.request.handle);
assert.equal(receipt[6], toBlock);
assert.equal(receipt[7], proof.settlement.receiptHash);
const signers = [0,1,2].filter(i => (receipt[5] >> BigInt(i)) & 1n);
assert(signers.length >= 2);
assert.deepEqual(signers, proof.settlement.signers);
const [result] = await logs(proof.settlement, address, "WinnerRevealed");
assert.equal(result.args.id, id);
assert.equal(result.args.requestId, requests[0].args.id);
assert.equal(BigInt(result.args.winner), receipt[1]);
assert.deepEqual((await readWinner(client, address, id)).winner, proof.winner);
assert.equal(proof.winner.index, Number(receipt[1]));
const refusals = await peekAttemptsRefused(client, { address, id, fromBlock, toBlock: BigInt(proof.refusalsAtBlock.block) });
assert.equal(refusals.count, proof.refusalsAtBlock.count);
assert(refusals.events.some(l => l.transactionHash === peek.hash));
console.log("Verified five distinct ballots, the mined refusal, one public handle and one threshold winner receipt.");
