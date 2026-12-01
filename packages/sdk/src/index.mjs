// Browser-safe viem helpers. Pin reads to one block so a callback cannot split a snapshot.
import { parseAbi } from "viem";

export const pollAbi = parseAbi([
  "function createWinnerOnlyElection(string title,string[] labels,uint64 durationBlocks) returns (uint256)",
  "function requestRunningCount(uint256 id,uint8 option)",
  "function winnerOnly(uint256 id) view returns (bool)",
  "function election(uint256 id) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "function labels(uint256 id) view returns (string[])",
  "function winner(uint256 id) view returns (uint8)",
  "event ElectionCreated(uint256 indexed id,address indexed organiser,string title,uint8 options,uint64 closesAt)",
  "event PeekRefused(uint256 indexed id,address indexed caller,uint8 option,bytes32 handle)",
  "event WinnerRevealed(uint256 indexed id,uint8 winner,uint256 indexed requestId)",
]);

export function createWinnerOnlyPoll(address, title, labels, durationBlocks) {
  return { address, abi: pollAbi, functionName: "createWinnerOnlyElection", args: [title, labels, BigInt(durationBlocks)] };
}

export function requestRunningCount(address, id, option) {
  return { address, abi: pollAbi, functionName: "requestRunningCount", args: [BigInt(id), option] };
}

export async function readWinner(client, address, id, blockNumber) {
  blockNumber ??= await client.getBlockNumber();
  const read = (functionName) => client.readContract({ address, abi: pollAbi, functionName, args: [BigInt(id)], blockNumber });
  const [mode, poll] = await Promise.all([read("winnerOnly"), read("election")]);
  if (!mode) throw Error("Expected a winner-only poll");
  if (!poll.finalised) return { blockNumber, finalised: false, winner: null };
  const [index, labels] = await Promise.all([read("winner"), read("labels")]);
  return { blockNumber, finalised: true, winner: { index, label: labels[index] } };
}

// Supply the creation block for a poll lifetime count. A narrower inclusive range is suitable for pagination.
export async function peekAttemptsRefused(client, { address, id, fromBlock, toBlock }) {
  const end = BigInt(toBlock ?? await client.getBlockNumber());
  const start = BigInt(fromBlock);
  let last = end;
  if (end - start >= 2000n) {
    // The voting deadline is immutable. Long-lived dashboards can skip every block after it.
    const poll = await client.readContract({ address, abi: pollAbi, functionName: "election", args: [BigInt(id)] });
    if (poll.closesAt <= end) last = poll.closesAt - 1n;
  }
  const events = [];
  for (let from = start; from <= last; from += 2000n) {
    events.push(...await client.getContractEvents({
      address, abi: pollAbi, eventName: "PeekRefused", args: { id: BigInt(id) }, strict: true,
      fromBlock: from, toBlock: from + 1999n < last ? from + 1999n : last,
    }));
  }
  return { count: events.length, events, toBlock: end };
}
