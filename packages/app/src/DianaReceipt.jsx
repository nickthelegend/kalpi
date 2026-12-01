import { useEffect, useState } from "react";
import { parseAbi, parseEventLogs } from "viem";

const abi = parseAbi([
  "event DecryptionSettled(uint256 indexed id,bytes32 indexed handle,uint64 plaintext,bytes32 ctDigest,uint64 batchId,uint256 signers,bytes32 receiptHash)",
  "event UserDecryptionRequested(uint256 indexed id,bytes32 indexed handle,address indexed user,bytes32 kemKeyHash)",
]);

export default function DianaReceipt({ client, deployment, hash }) {
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      if ((await client.getChainId()) !== deployment.chainId)
        throw Error("Unexpected chain ID");
      const tx = await client.getTransactionReceipt({ hash });
      if (tx.status !== "success") throw Error("Transaction did not succeed");
      const [event] = parseEventLogs({
        abi,
        logs: tx.logs.filter(
          (l) =>
            l.address.toLowerCase() === deployment.fhish.oracle.toLowerCase(),
        ),
        strict: true,
      });
      if (!event)
        throw Error("This transaction has no matching Diana oracle event.");
      if (active) setReceipt({ event, block: tx.blockNumber });
    }
    load().catch((e) => {
      if (active) setError(e.shortMessage ?? e.message);
    });
    return () => {
      active = false;
    };
  }, [client, deployment, hash, attempt]);
  const a = receipt?.event.args;
  const settled = receipt?.event.eventName === "DecryptionSettled";
  const record = [
    ...(deployment.election.counts ?? []).map((c) => c.transaction),
    ...(deployment.election.receipts ?? []),
  ].find((r) => r.hash === hash);
  return (
    <div className="wrap">
      <header className="mast">
        <span className="brand">
          <span className="brandmark">S</span> Secret Tally
        </span>
        <span className="network">qorechain-diana · 9800</span>
      </header>
      <nav aria-label="Poll desk">
        <a href="/diana">Public poll register</a>
      </nav>
      <main className="sheet oracle-detail">
        {error ? (
          <>
            <h1>Receipt unavailable</h1>
            <p role="alert">{error}</p>
            <button
              className="secondary"
              onClick={() => {
                setError("");
                setAttempt(attempt + 1);
              }}
            >
              Retry
            </button>
          </>
        ) : !receipt ? (
          <p role="status">Reading the oracle event from Diana…</p>
        ) : (
          <>
            <div className="paper-meta">
              <span>Fhish decryption oracle</span>
              <span>Block {Number(receipt.block).toLocaleString("en-US")}</span>
            </div>
            <h1>{settled ? "Threshold receipt" : "Private receipt request"}</h1>
            <dl>
              <div>
                <dt>Oracle event</dt>
                <dd>{receipt.event.eventName}</dd>
              </div>
              <div>
                <dt>Request</dt>
                <dd>#{String(a.id)}</dd>
              </div>
              {settled ? (
                <>
                  <div>
                    <dt>Accepted count</dt>
                    <dd>{String(a.plaintext)}</dd>
                  </div>
                  <div>
                    <dt>Committee signatures</dt>
                    <dd>
                      Nodes{" "}
                      {[0, 1, 2]
                        .filter((i) => (a.signers >> BigInt(i)) & 1n)
                        .join(" + ")}
                    </dd>
                  </div>
                  <div>
                    <dt>Receipt hash</dt>
                    <dd>{a.receiptHash}</dd>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <dt>Voter</dt>
                    <dd>{a.user}</dd>
                  </div>
                  <div>
                    <dt>Encrypted ballot handle</dt>
                    <dd>{a.handle}</dd>
                  </div>
                  <div>
                    <dt>Recipient key hash</dt>
                    <dd>{a.kemKeyHash}</dd>
                  </div>
                </>
              )}
            </dl>
            {record && (
              <a className="guide-link" href={record.explorer}>
                Open transaction in the explorer ↗
              </a>
            )}
          </>
        )}
      </main>
    </div>
  );
}
