// Verify checked-in receipts and poll state from public endpoints. No signing configuration is needed.
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  createPublicClient,
  http,
  keccak256,
  parseAbi,
  parseEventLogs,
  toHex,
} from "viem";
const json = (url) =>
  JSON.parse(fs.readFileSync(new URL(url, import.meta.url)));
const proof = json("../../../../docs/proof/diana-e2e.json");
const d = json("../../../../deployments/diana.json");
const rpc = createPublicClient({
  transport: http("https://evm-testnet.qore.host"),
});
const rest = async (path) => {
  const r = await fetch("https://api-testnet.qore.host" + path, {
    signal: AbortSignal.timeout(15000),
  });
  assert(r.ok, "Diana REST returned " + r.status);
  return r.json();
};
const abi = parseAbi([
  "function fhishExecutor() view returns (address)",
  "function oracle() view returns (address)",
  "function election(uint256) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "function results(uint256) view returns (uint64[])",
  "function tallies(uint256) view returns (bytes32[])",
  "function ballotOf(uint256,address) view returns (bytes32)",
  "function keys(address) view returns (bytes32,bytes32,bytes32,uint64)",
  "function requestUserDecryption(bytes32) returns (uint256)",
  "error NotAllowed(bytes32,address)",
  "function requestDecryption(bytes32,bytes4) returns (uint256)",
  "error NotPubliclyDecryptable(bytes32)",
  "function receipts(uint256) view returns (bytes32,uint64,bytes32,uint64,uint64,uint256,uint64,bytes32)",
  "event UserDecryptionRequested(uint256 indexed id,bytes32 indexed handle,address indexed user,bytes32 kemKeyHash)",
  "event BallotCast(uint256 indexed id,address indexed voter,bytes32 nullifier,bytes32 ballot)",
  "event Counted(uint256 indexed id,uint8 option,uint64 votes,uint256 requestId)",
]);
const read = (address, functionName, args = [], blockNumber) =>
  rpc.readContract({ address, abi, functionName, args, blockNumber });
assert.equal(await rpc.getChainId(), 9800);
assert.equal(
  keccak256(await rpc.getCode({ address: d.tally })),
  d.runtimeCodeHash,
);
for (const [fn, want] of [
  ["fhishExecutor", d.fhish.executor],
  ["oracle", d.fhish.oracle],
]) {
  assert.equal((await read(d.tally, fn)).toLowerCase(), want.toLowerCase());
}
for (const [label, tx] of Object.entries(proof.transactions)) {
  const id = tx.nativeHash ?? tx.hash;
  assert.equal(tx.explorer, "https://explore.qore.network/tx/" + id);
  const { tx_response: receipt } = await rest("/cosmos/tx/v1beta1/txs/" + id);
  assert.equal(receipt.txhash, id);
  assert.equal(Number(receipt.code), 0);
  assert.equal(Number(receipt.height), tx.block);
  if (tx.nativeHash) {
    const r = await rpc.getTransactionReceipt({ hash: tx.hash });
    assert(r.status === "success" && r.blockNumber === BigInt(tx.block));
    assert(
      receipt.events.some(
        (e) =>
          e.type === "ethereum_tx" &&
          e.attributes.some(
            (a) =>
              a.key === "ethereumTxHash" && a.value.toLowerCase() === tx.hash,
          ),
      ),
    );
  }
  console.log(label, tx.block);
}
for (const a of Object.values(proof.accounts)) {
  const [pq, kem] = await Promise.all([
    rest("/qorechain/pqc/v1/account/" + a.native),
    rest("/qorechain/pqc/v1/kem/" + a.native),
  ]);
  assert(pq.account.possession_proven && kem.found);
  const hash = (value) => keccak256(toHex(Buffer.from(value, "base64")));
  const binding = await read(d.fhish.sealKeys, "keys", [a.hex]);
  assert.equal(hash(pq.account.public_key), binding[2]);
  assert.equal(binding[2], a.mlDsa87KeyHash);
  assert.equal(hash(kem.key.public_key), binding[0]);
  assert.equal(binding[0], a.mlKem1024KeyHash);
}
const id = BigInt(proof.election.id);
for (const check of [
  proof.election.openingPrivacy,
  proof.election.sealed,
].filter(Boolean)) {
  const block = BigInt(check.privateRequest.block);
  try {
    const election = await read(d.tally, "election", [id], block);
    assert(!election.closed && !election.finalised);
    assert.equal(election.ballots, check === proof.election.sealed ? 5n : 0n);
    assert.deepEqual(await read(d.tally, "results", [id], block), []);
    assert.equal(
      (await read(d.tally, "tallies", [id], block))[0],
      check.handle,
    );
    for (const [req, args] of [
      [check.privateRequest, [check.handle]],
      [check.publicRequest, [check.handle, "0x00000000"]],
    ]) {
      await assert.rejects(
        rpc.simulateContract({
          address: d.fhish.oracle,
          abi,
          functionName: req.method,
          args,
          account: req.caller,
          blockNumber: block,
        }),
        (e) =>
          e.walk?.((err) => err.data?.errorName)?.data?.errorName ===
          req.revert,
      );
    }
  } catch (err) {
    if (
      !/prun|historical state|missing trie node|version does not exist/i.test(
        String(err),
      )
    )
      throw err;
    console.log("Historical eth_call unavailable at block", String(block));
  }
}
const logs = await rpc.getContractEvents({
  address: d.tally,
  abi,
  eventName: "BallotCast",
  args: { id },
  fromBlock: BigInt(d.election.create.block),
  toBlock: BigInt(d.election.close.block),
});
console.log("On-chain ballots", logs.length);
if (proof.status === "pass") {
  const election = await read(d.tally, "election", [id]);
  assert(election.closed && election.finalised && election.pending === 0);
  assert.equal(election.ballots, 5n);
  assert.equal(logs.length, 5);
  assert.equal(new Set(logs.map((l) => l.args.nullifier)).size, 5);
  for (const [role, vote] of Object.entries(proof.ballots)) {
    const log = logs.find((l) => l.transactionHash === vote.transaction.hash);
    assert.equal(log.args.voter.toLowerCase(), vote.address.toLowerCase());
    assert.equal(log.args.nullifier, proof.accounts[role].mlDsa87KeyHash);
    const opened = proof.receipts[role];
    assert.equal(log.args.ballot, opened.handle);
    assert.equal(
      await read(d.tally, "ballotOf", [id, vote.address]),
      opened.handle,
    );
    const rc = await rpc.getTransactionReceipt({
      hash: opened.transaction.hash,
    });
    const [req] = parseEventLogs({
      abi,
      logs: rc.logs.filter(
        (l) => l.address.toLowerCase() === d.fhish.oracle.toLowerCase(),
      ),
      eventName: "UserDecryptionRequested",
      strict: true,
    });
    assert.equal(req.args.user.toLowerCase(), vote.address.toLowerCase());
    assert.equal(req.args.handle, opened.handle);
    assert.equal(req.args.id, BigInt(opened.request));
    assert.equal(req.args.kemKeyHash, proof.accounts[role].mlKem1024KeyHash);
  }
  assert.deepEqual(
    (await read(d.tally, "results", [id])).map(Number),
    proof.results,
  );
  const counted = await rpc.getContractEvents({
    address: d.tally,
    abi,
    eventName: "Counted",
    args: { id },
    fromBlock: BigInt(d.election.close.block),
    toBlock: BigInt(Math.max(...proof.counts.map(c => c.transaction.block))),
  });
  assert.equal(counted.length, proof.counts.length);
  assert.equal(new Set(counted.map((l) => l.args.option)).size, election.options);
  for (const l of counted) {
    const c = proof.counts.find((c) => c.option === l.args.option);
    assert.equal(c.votes, Number(l.args.votes));
    assert.equal(c.transaction.hash, l.transactionHash);
    const r = await read(d.fhish.oracle, "receipts", [l.args.requestId]);
    assert.equal(r[1], l.args.votes);
    assert.equal(r[6], l.blockNumber);
    assert.equal(r[7], c.receiptHash);
    const indices = [0, 1, 2].filter((i) => (r[5] >> BigInt(i)) & 1n);
    assert(indices.length >= 2);
    assert.deepEqual(indices, c.signers);
  }
}
console.log(
  "Verified public deployment, account bindings and recorded transaction history.",
);
