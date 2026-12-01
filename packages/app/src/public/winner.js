// The winner-only poll (KalpiPoll, Codex's contract): only the winning option is ever opened, computed while
// encrypted (FHE argmax, lowest index wins ties), and refused peeks are recorded on chain as PeekRefused events.
// Everything here is read live from Diana; the transcript only supplies the address, poll id and its creation block.
import { parseAbi } from "viem";
import { peekAttemptsRefused, pollAbi } from "@kalpi/sdk";
import w from "../../../../docs/proof/diana-winner.json";
import { deployment, pub } from "./diana.js";

export { w as winnerRecord };
const id = BigInt(w.poll.id);
const fromBlock = BigInt(w.transactions.create.block);
const revealAbi = parseAbi(["event WinnerRevealed(uint256 indexed id,uint8 winner,uint256 indexed requestId)"]);
const oracleAbi = parseAbi(["function receipts(uint256 id) view returns (bytes32 handle,uint64 plaintext,bytes32 ctDigest,uint64 batchId,uint64 seq,uint256 signers,uint64 settledAt,bytes32 receiptHash)"]);

export async function loadWinnerPoll() {
  const head = await pub.getBlockNumber();
  const read = (functionName) => pub.readContract({ address: w.contract, abi: pollAbi, functionName, args: [id], blockNumber: head });
  const [mode, e, labels, refused] = await Promise.all([
    read("winnerOnly"), read("election"), read("labels"),
    peekAttemptsRefused(pub, { address: w.contract, id, fromBlock, toBlock: head }),
  ]);
  if (!mode) throw new Error("The recorded poll is not a winner-only poll.");
  let winner = null, reveal = null;
  if (e.finalised) {
    const index = await read("winner");
    // Diana's RPC serves at most 10,000 blocks per log query; the reveal lands soon after close, so search that window.
    const from = BigInt(w.transactions.close?.block ?? w.transactions.create.block);
    const [ev] = await pub.getContractEvents({ address: w.contract, abi: revealAbi, eventName: "WinnerRevealed", args: { id }, fromBlock: from, toBlock: head < from + 9999n ? head : from + 9999n, strict: true });
    let signers = [];
    if (ev) {
      const r = await pub.readContract({ address: deployment.fhish.oracle, abi: oracleAbi, functionName: "receipts", args: [ev.args.requestId], blockNumber: head });
      signers = [0, 1, 2].filter((i) => (r[5] >> BigInt(i)) & 1n);
      reveal = { hash: ev.transactionHash, block: Number(ev.blockNumber), requestId: String(ev.args.requestId), receiptHash: r[7], signers };
    }
    winner = { index: Number(index), label: labels[Number(index)] };
  }
  return { head: Number(head), e, labels, winner, reveal, refused: { count: refused.count, events: refused.events.map((x) => ({ hash: x.transactionHash, block: Number(x.blockNumber), caller: x.args.caller, option: Number(x.args.option) })) } };
}
