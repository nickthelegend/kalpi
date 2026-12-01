import { useEffect, useState } from "react";
import { createPublicClient, http, parseAbi } from "viem";
import DianaReceipt from "./DianaReceipt.jsx";
import deployment from "../../../deployments/diana.json";
import proof from "../../../docs/proof/diana-e2e.json";

const pub = createPublicClient({
  transport: http("https://evm-testnet.qore.host", { timeout: 12000 }),
});
const abi = parseAbi([
  "function election(uint256 id) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "function labels(uint256 id) view returns (string[])",
  "function tallies(uint256 id) view returns (bytes32[])",
  "function results(uint256 id) view returns (uint64[])",
]);
const oracle = parseAbi([
  "error NotAllowed(bytes32 handle,address user)",
  "function requestUserDecryption(bytes32 handle) returns (uint256)",
]);
const id = BigInt(deployment.election.id);
const read = (fn, block) =>
  pub.readContract({
    address: deployment.tally,
    abi,
    functionName: fn,
    args: [id],
    blockNumber: block,
  });
export default function Diana() {
  const hash = new URLSearchParams(window.location.search).get("receipt");
  return hash ? (
    <DianaReceipt client={pub} deployment={deployment} hash={hash} />
  ) : (
    <DianaPoll />
  );
}
function DianaPoll() {
  const [poll, setPoll] = useState(null),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [peek, setPeek] = useState("");
  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [head, chain] = await Promise.all([
          pub.getBlockNumber(),
          pub.getChainId(),
        ]);
        if (chain !== deployment.chainId) throw Error("Unexpected chain ID");
        const [e, labels] = await Promise.all([
          read("election", head),
          read("labels", head),
        ]);
        if (!e.options) throw Error("Poll missing from the contract");
        const totals = e.finalised ? await read("results", head) : [];
        if (mounted) {
          setPoll({ e, labels, head, totals });
          setError("");
        }
      } catch (ex) {
        if (mounted) setError(ex.shortMessage ?? ex.message);
      }
    }
    load();
    const timer = setInterval(load, 15000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [attempt]);
  async function tryPeek() {
    setPeek("Checking the oracle…");
    try {
      const [handle] = await read("tallies", poll.head);
      await pub.simulateContract({
        address: deployment.fhish.oracle,
        abi: oracle,
        functionName: "requestUserDecryption",
        args: [handle],
        account: poll.e.organiser,
        blockNumber: poll.head,
      });
      setPeek("The oracle permitted this request.");
    } catch (ex) {
      const name = ex.walk?.((e) => e.data?.errorName)?.data?.errorName;
      setPeek(
        name === "NotAllowed"
          ? "NotAllowed · Diana refused the organiser’s request for a running count."
          : (ex.shortMessage ?? ex.message),
      );
    }
  }
  const e = poll?.e;
  return (
    <div className="wrap">
      <header className="mast">
        <div className="brand">
          <span className="brandmark">S</span> Secret Tally
        </div>
        <span className="network">qorechain-diana · 9800</span>
      </header>
      <nav aria-label="Poll desk">
        <strong>Public poll register</strong>
        <a className="guide-link" href="/docs/verify">
          Docs
        </a>
      </nav>
      {error ? (
        <main className="sheet blank">
          <h1>Chain unavailable</h1>
          <p role="alert">{error}</p>
          <button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry
          </button>
        </main>
      ) : !poll ? (
        <main className="sheet blank">
          <h1>Reading the poll…</h1>
          <p role="status">Checking Diana’s latest block.</p>
        </main>
      ) : (
        <main className="desk">
          <section className="sheet ballot">
            <div className="paper-meta">
              <span>Ballot paper / {String(id).padStart(2, "0")}</span>
              <span>
                {e.closed
                  ? "Closed"
                  : poll.head >= e.closesAt
                    ? "Voting ended"
                    : "Voting open"}
              </span>
            </div>
            <h1>{e.title}</h1>
            <div className="choices">
              <p>Ballot options</p>
              {poll.labels.map((l, i) => (
                <div className="option" key={l}>
                  <span>{l}</span>
                  <small>{String.fromCharCode(65 + i)}</small>
                </div>
              ))}
            </div>
            <section className="personal">
              <h3>Verify on the explorer</h3>
              <div className="diana-links">
                {[
                  [deployment.deployment, "Contract deployment"],
                  [deployment.election.create, "Poll opening"],
                  [
                    proof.transactions["voter1.sealBinding"],
                    "Voter key binding",
                  ],
                  [proof.transactions["voter1.vote"], "Encrypted ballot"],
                  [proof.transactions.close, "Poll close"],
                  [proof.counts?.[0]?.transaction, "Threshold reveal"],
                ]
                  .filter(([tx]) => tx)
                  .map(([tx, label]) => (
                    <a key={label} href={tx.explorer}>
                      {label} ↗
                    </a>
                  ))}
              </div>
            </section>
            {e.finalised && deployment.election.counts && (
              <section className="personal">
                <h3>Inspect the oracle events</h3>
                <div className="diana-links">
                  {deployment.election.counts.map((c) => (
                    <a key={c.option} href={"?receipt=" + c.transaction.hash}>
                      {poll.labels[c.option]} · threshold receipt ↗
                    </a>
                  ))}
                </div>
              </section>
            )}
            {e.finalised && proof.receipts && (
              <section className="personal">
                <h3>Private receipt checks</h3>
                <p>The voter clients compared their opened choices locally.</p>
                <div className="receipt-checks">
                  {Object.entries(proof.receipts)
                    .filter(([, r]) => r.matched)
                    .map(([role, r]) => (
                      <a key={role} href={"?receipt=" + r.transaction.hash}>
                        <strong>Voter {role.replace("voter", "")}</strong>
                        <span>
                          Matched · nodes {r.verifiedNodes.join(" + ")} ↗
                        </span>
                      </a>
                    ))}
                </div>
              </section>
            )}
          </section>
          <aside className="register">
            <div className="register-title">
              <span className="status-dot" /> Live poll register
            </div>
            <div className="sealed-stage">
              <img
                className="register-art"
                src={e.finalised ? "/art/opened.webp" : "/art/sealed.webp"}
                alt=""
              />
              <div className="stage-caption">
                <span>Poll {String(id).padStart(2, "0")}</span>
                <span>{e.finalised ? "Revealed" : "Sealed"}</span>
              </div>
            </div>
            <div className="register-body">
              <h2>
                {e.finalised
                  ? "Final result"
                  : e.closed
                    ? "Reveal in progress"
                    : "Counts hidden"}
              </h2>
              <p className="turnout">
                {String(e.ballots)} {e.ballots === 1n ? "ballot" : "ballots"}{" "}
                cast.
              </p>
              {e.finalised ? (
                <div className="totals">
                  {poll.labels.map((l, i) => (
                    <div key={l}>
                      <span>{l}</span>
                      <b>{String(poll.totals[i])}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <p className="detail">
                    Anyone can check turnout. Each option count needs two
                    committee signatures to settle after close.
                  </p>
                  {!e.closed && (
                    <button className="peek" onClick={tryPeek}>
                      Try to peek as organiser ↗
                    </button>
                  )}
                  {peek && (
                    <p className="detail" role="status">
                      {peek}
                    </p>
                  )}
                </>
              )}
            </div>
          </aside>
          <section className="chain">
            <div>
              <h3>Diana block {String(poll.head)}</h3>
              <p>Voting deadline · block {String(e.closesAt)}</p>
            </div>
            <button
              className="secondary"
              onClick={() => setAttempt(attempt + 1)}
            >
              Refresh from chain
            </button>
          </section>
        </main>
      )}
      <footer>Secret Tally · Fhish on QoreChain</footer>
    </div>
  );
}
