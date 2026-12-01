// Verify checked-in receipts and poll state from public endpoints. No signing configuration is needed.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createPublicClient, http, keccak256, parseAbi, toHex } from "viem";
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
  "function results(uint256) view returns (uint64[])",
  "function tallies(uint256) view returns (bytes32[])",
  "function ballotOf(uint256,address) view returns (bytes32)",
  "function keys(address) view returns (bytes32,bytes32,bytes32,uint64)",
  "function requestUserDecryption(bytes32) returns (uint256)",
  "error NotAllowed(bytes32,address)",
  "function requestDecryption(bytes32,bytes4) returns (uint256)",
  "error NotPubliclyDecryptable(bytes32)",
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
  toBlock: "latest",
});
console.log("On-chain ballots", logs.length);
if (proof.status === "pass") {
  assert.equal(logs.length, 5);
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
    toBlock: "latest",
  });
  assert.equal(counted.length, proof.counts.length);
  for (const l of counted) {
    const c = proof.counts.find((c) => c.option === l.args.option);
    assert.equal(c.votes, Number(l.args.votes));
    assert.equal(c.transaction.hash, l.transactionHash);
  }
}
console.log(
  "Verified public deployment, account bindings and recorded transaction history.",
);
