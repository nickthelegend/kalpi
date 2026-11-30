import { decodeEventLog } from "viem";
import { A, dep, pub, relayerStatus } from "@fhish/dashboard/src/lib/fhish.js";
import config from "./generated/tally.json";

export const deployment = config.deployment;
const abi = config.abi;
const address = deployment?.tally;
export const read = (functionName, args = [], blockNumber) =>
  pub.readContract({ address, abi, functionName, args, blockNumber });
export async function send(wallet, functionName, args) {
  const hash = await wallet.writeContract({ address, abi, functionName, args, gas: 12_000_000n });
  const rc = await pub.waitForTransactionReceipt({ hash });
  if (rc.status !== "success") throw new Error(`${functionName} reverted. Refresh the poll and try again.`);
  return rc;
}
export function createdId(receipt) {
  const event = abi.find((item) => item.name === "ElectionCreated");
  for (const log of receipt.logs.filter((log) => log.address.toLowerCase() === address.toLowerCase())) {
    const result = decodeEventLog({ abi: [event], ...log });
    if (result.eventName === "ElectionCreated") return result.args.id;
  }
  throw new Error("The new poll ID was missing from the transaction receipt.");
}
export async function snapshot(selected, voter) {
  const head = await pub.getBlockNumber();
  const [count, health] = await Promise.all([read("electionCount", [], head), relayerStatus()]);
  if (!count) return { count, health, head };
  const id = selected && selected <= count ? selected : count;
  const [e, labels, mine] = await Promise.all([
    read("election", [id], head),
    read("labels", [id], head),
    read("ballotOf", [id, voter], head),
  ]);
  const results = e.finalised ? await read("results", [id], head) : [];
  return { count, id, head, e, labels, mine, results, health };
}
export async function signerReceipts(id) {
  const counted = await pub.getContractEvents({
    address,
    abi,
    eventName: "Counted",
    args: { id },
    fromBlock: BigInt(deployment.deployedAt),
    toBlock: "latest",
    strict: true,
  });
  return Promise.all(
    counted.map(async (log) => {
      const { requestId, option, votes } = log.args;
      const receipt = await pub.readContract({
        address: dep.oracle,
        abi: A.FhishDecryptionOracle,
        functionName: "receipts",
        args: [requestId],
      });
      // The oracle's public struct getter returns its fields in declaration order.
      const [, plaintext, , , , bitmap, block, hash] = receipt;
      if (plaintext !== votes || block !== log.blockNumber)
        throw new Error("Oracle receipt does not match the count.");
      return {
        option,
        hash,
        block,
        requestId,
        tx: log.transactionHash,
        signers: [0, 1, 2].filter((i) => (bitmap >> BigInt(i)) & 1n),
      };
    }),
  );
}
