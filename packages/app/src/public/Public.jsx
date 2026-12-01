import { useEffect, useState } from "react";
import { parseAbi, parseEventLogs } from "viem";
import {
  EXPLORER, POLL_ID, RELAYER_URL, addr, attestBallot, chainVerdict, deployment, loadPoll, n, peek, proof, pub,
  relayerStatus, sealChoice, short, signBallot, tx, visitor,
} from "./diana.js";
import "./design.css";

const REPO = "https://github.com/nickthelegend/secret-tally";
const voters = Object.keys(proof.ballots ?? {}).sort();
const ballotTx = (i) => deployment.election.ballots?.[i];
const lastBallotBlock = Math.max(...(deployment.election.ballots ?? []).map((b) => b.block));
const letter = (i) => String.fromCharCode(65 + i);

function useLive() {
  const [poll, setPoll] = useState(null);
  const [error, setError] = useState("");
  const [relayer, setRelayer] = useState(undefined);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () =>
      loadPoll().then(
        (p) => live && (setPoll(p), setError("")),
        (e) => live && setError(e.shortMessage ?? e.message),
      );
    load();
    relayerStatus().then((s) => live && setRelayer(s));
    const t = setInterval(load, 15_000);
    return () => ((live = false), clearInterval(t));
  }, [attempt]);
  return { poll, error, relayer, retry: () => (setError(""), setAttempt((a) => a + 1)) };
}

export default function Public() {
  const receipt = new URLSearchParams(location.search).get("receipt");
  const live = useLive();
  useEffect(() => {
    document.title = receipt ? "Oracle receipt · Secret Tally" : "Secret Tally · counted in the dark";
  }, [receipt]);
  return (
    <div className="st">
      <a className="skip" href="#main">Skip to content</a>
      <Nav live={live} />
      {receipt ? <ReceiptPage hash={receipt} /> : <Home live={live} />}
      <Footer />
    </div>
  );
}

// ---------------------------------------------------------------- chrome

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--cobalt)" />
      <path d="M9 13h14M9 17.5h14M9 22h9" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="9" y="8" width="14" height="3.4" rx="1.7" fill="var(--rim)" />
    </svg>
  );
}

export function Nav({ live, docs = false }) {
  const head = live?.poll?.head;
  const links = [["Poll", "#poll"], ["Register", "#register"], ["Reveal", "#reveal"], ["Receipts", "#receipts"], ["Verify", "#verify"]];
  return (
    <header className="nav">
      <div className="nav-in">
        <a className="brand" href="/"><Mark /> Secret Tally</a>
        <nav aria-label="Sections" className="nav-links">
          {links.map(([l, h]) => <a key={l} href={docs ? "/" + h : h}>{l}</a>)}
          <a href="/docs" aria-current={docs ? "page" : undefined}>Docs</a>
        </nav>
        {live && (
          <div className="nav-status">
            <span className={"pill " + (live.error ? "pill-red" : head ? "pill-live" : "")} title="qorechain-diana, EVM chain 9800">
              <i aria-hidden="true" /> {live.error ? "Diana unreachable" : head ? <>Diana · <span className="mono">#{n(head)}</span></> : "Diana · reading…"}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <div className="foot-in">
        <div>
          <a className="brand" href="/"><Mark /> Secret Tally</a>
          <p>Encrypted ballots on QoreChain, built on Fhish. MIT licence. 3D art generated with ChatGPT.</p>
        </div>
        <nav aria-label="Footer">
          <a href="/docs">Docs</a>
          <a href="/docs/threat-model">Threat model</a>
          <a href={REPO}>Source on GitHub ↗</a>
          <a href={EXPLORER}>QoreChain explorer ↗</a>
        </nav>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------- home

function Home({ live }) {
  const { poll, error, retry } = live;
  return (
    <main id="main">
      <Hero poll={poll} />
      {error ? (
        <section className="wrap"><div className="state state-error" role="alert">
          <h2>Diana did not answer</h2>
          <p>{error}</p>
          <p className="muted">Every number on this page is read from qorechain-diana, so nothing is shown until the chain answers.</p>
          <button className="btn" onClick={retry}>Try again</button>
        </div></section>
      ) : !poll ? (
        <section className="wrap"><div className="state" role="status"><span className="spinner" aria-hidden="true" /> Reading poll #{String(POLL_ID)} from Diana…</div></section>
      ) : (
        <>
          <Kpis poll={poll} />
          <PollSection poll={poll} relayer={live.relayer} />
          <Register poll={poll} />
          <Reveal poll={poll} />
          <Receipts poll={poll} />
          <Verify poll={poll} relayer={live.relayer} />
        </>
      )}
    </main>
  );
}

function Hero({ poll }) {
  return (
    <section className="hero">
      <div className="wrap hero-in">
        <div className="hero-copy">
          <p className="eyebrow"><span className="dot" aria-hidden="true" /> Live on QoreChain Diana · poll #{String(POLL_ID)}</p>
          <h1>
            <span className="soft">The fest’s own People’s Choice vote hides its counts by promise.</span>{" "}
            Secret Tally hides them <em>by math.</em>
          </h1>
          <p className="lede">
            Every ballot is encrypted in the voter’s browser and added up while still encrypted. Nobody, the organiser
            included, can read a running count. At close, two of three committee nodes must sign before any total opens.
          </p>
          <div className="cta">
            <a className="btn" href="#poll">See the live poll</a>
            <a className="btn btn-ghost" href="#desk">Seal a test ballot</a>
          </div>
        </div>
        <figure className="hero-art">
          <img src="/art/3d/ballot-box.webp" width="1400" height="788" alt="A frosted blue glass ballot box lit from inside by a square lattice, a white envelope going into its slot" fetchPriority="high" />
          {poll && (
            <figcaption className="hero-chip">
              <b>{String(poll.e.ballots)} ballots</b>
              <span>{poll.e.finalised ? "counts opened 2-of-3" : "counts hidden"}</span>
            </figcaption>
          )}
        </figure>
      </div>
    </section>
  );
}

function Kpis({ poll }) {
  const { e } = poll;
  const tiles = [
    ["Encrypted ballots", String(e.ballots), "read from the contract now"],
    ["Running count while open", "Hidden", "TFHE, added up still encrypted"],
    ["Organiser peeks", "Refused", "NotAllowed, checked live below"],
    ["Opening a count", "2 of 3", "committee signatures (ML-DSA-87)"],
  ];
  return (
    <section className="wrap kpis" aria-label="Poll at a glance">
      {tiles.map(([k, v, s]) => (
        <div className="kpi" key={k}><span>{k}</span><b>{v}</b><small>{s}</small></div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------- the poll (Snapshot-style proposal page)

function status(poll) {
  const { e, head } = poll;
  if (e.finalised) return ["Final", "badge-final"];
  if (e.closed) return ["Revealing", "badge-wait"];
  if (head >= Number(e.closesAt)) return ["Voting ended", "badge-wait"];
  return ["Open", "badge-open"];
}

function PollSection({ poll, relayer }) {
  const [tab, setTab] = useState("overview");
  const { e, labels } = poll;
  const [label, cls] = status(poll);
  const tabs = [["overview", "Overview"], ["ballots", `Ballots (${String(e.ballots)})`], ["desk", "Cast"]];
  useEffect(() => {
    const go = () => location.hash === "#desk" && setTab("desk");
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  return (
    <section id="poll" className="wrap section">
      <div className="proposal">
        <div className="proposal-main">
          <div className="prop-meta">
            <span className={"badge " + cls}>{label}</span>
            <span className="mono muted">Poll #{String(POLL_ID)}</span>
            <span className="muted">by</span>
            <a className="addr" href={addr(e.organiser)}>{short(e.organiser, 4)} ↗</a>
          </div>
          <h2 className="prop-title">{e.title}</h2>
          <div className="tabs" role="tablist" aria-label="Poll">
            {tabs.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className="tab" id={"tab-" + k} aria-controls={"panel-" + k}
                onClick={() => { setTab(k); if (k === "desk") history.replaceState(null, "", "#desk"); }}>{l}</button>
            ))}
          </div>
          <div role="tabpanel" id={"panel-" + tab} aria-labelledby={"tab-" + tab}>
            {tab === "overview" && <Overview poll={poll} onCast={() => setTab("desk")} />}
            {tab === "ballots" && <Ballots />}
            {tab === "desk" && <Desk poll={poll} relayer={relayer} />}
          </div>
          <span id="desk" className="anchor" aria-hidden="true" />
        </div>
        <aside className="proposal-rail">
          <Results poll={poll} />
          <Timeline poll={poll} />
        </aside>
      </div>
      {tab !== "desk" && <a className="sticky-cta" href="#desk" onClick={() => setTab("desk")}>Seal a test ballot in this tab →</a>}
    </section>
  );
}

function Overview({ poll, onCast }) {
  const { e, labels } = poll;
  return (
    <div className="overview">
      <p>
        The festival asked which space to open next. {String(e.ballots)} registered voters each sealed one choice in their
        own browser and signed it with their QoreChain ML-DSA-87 key. While the poll was open the contract held three
        encrypted counts, one per option, and nobody could read them. The poll closed at block{" "}
        <span className="mono">{n(e.closesAt)}</span>; then two of three Fhish committee nodes signed each count open.
      </p>
      <h3 className="h-sub">Options</h3>
      <ol className="options">
        {labels.map((l, i) => (
          <li key={l}><span className="opt-key">{letter(i)}</span><span>{l}</span></li>
        ))}
      </ol>
      <div className="callout">
        <img src="/art/3d/sealed-envelope.webp" width="96" height="96" alt="" loading="lazy" />
        <div>
          <b>Try the voting desk.</b>
          <p>Encrypt and sign a real ballot for this poll in your browser, then ask Diana whether it would count. Nothing is sent and it costs nothing.</p>
        </div>
        <button className="btn btn-small" onClick={onCast}>Open the desk</button>
      </div>
    </div>
  );
}

function Ballots() {
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr">The five encrypted ballots cast in poll #{String(POLL_ID)}</caption>
        <thead><tr><th>Voter</th><th>Ciphertext</th><th>Encrypted in</th><th>Ballot handle</th><th>Block</th></tr></thead>
        <tbody>
          {voters.map((v, i) => {
            const b = proof.ballots[v];
            const t = ballotTx(i) ?? b.transaction;
            return (
              <tr key={v}>
                <td data-label="Voter"><a className="addr" href={addr(b.address)}>{short(b.address, 4)} ↗</a></td>
                <td data-label="Ciphertext" className="mono">{n(b.ciphertextBytes)} B</td>
                <td data-label="Encrypted in" className="mono">{n(b.encryptMs)} ms</td>
                <td data-label="Ballot handle" className="mono" title={b.handle}>{short(b.handle, 6)}</td>
                <td data-label="Block"><a className="mono" href={tx(t)}>{n(t.block)} ↗</a></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="note">Each ballot is a TFHE ciphertext of the choice’s index. The chain stores only its handle; the choice is not in any of these transactions.</p>
    </div>
  );
}

function Results({ poll }) {
  const { e, labels, results, counts } = poll;
  const total = results.reduce((a, b) => a + b, 0);
  const top = Math.max(...results);
  return (
    <div className="card">
      <div className="card-head"><h3>Results</h3><span className="muted small">{e.finalised ? "opened 2-of-3" : "hidden"}</span></div>
      {!e.finalised ? (
        <div className="hidden-counts">
          {labels.map((l, i) => (
            <div key={l} className="res"><div className="res-top"><span>{l}</span><b className="mono">••</b></div><div className="bar bar-sealed" /></div>
          ))}
          <p className="note">{String(e.ballots)} ballots, counts hidden until close.</p>
        </div>
      ) : (
        labels.map((l, i) => {
          const c = counts.find((x) => x.option === i);
          const pct = total ? Math.round((results[i] / total) * 1000) / 10 : 0;
          return (
            <div key={l} className="res">
              <div className="res-top"><span>{l}</span><b className="mono">{results[i]} <small>· {pct}%</small></b></div>
              <div className="bar"><i className={results[i] === top && top > 0 ? "lead" : ""} style={{ width: pct + "%" }} /></div>
              {c && (
                <div className="res-foot">
                  <span className="chips">{[0, 1, 2].map((k) => <span key={k} className={"chip " + (c.onChain.signers.includes(k) ? "on" : "")}>Node {k}</span>)}</span>
                  <a className="mono small" href={"?receipt=" + c.transaction.hash}>receipt {short(c.onChain.receiptHash, 4)}</a>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function Timeline({ poll }) {
  const el = deployment.election;
  const ballots = el.ballots ?? [];
  const counts = [...(el.counts ?? [])].sort((a, b) => a.transaction.block - b.transaction.block);
  const rows = [
    ["Poll opened", el.create],
    [`${ballots.length} encrypted ballots`, ballots[ballots.length - 1], ballots.length ? `blocks ${n(ballots[0].block)}–${n(ballots[ballots.length - 1].block)}` : null],
    ["Closed, counts requested", el.close],
    ["Last count signed open", counts[counts.length - 1]?.transaction],
  ].filter(([, t]) => t);
  return (
    <div className="card">
      <div className="card-head"><h3>Timeline</h3></div>
      <ol className="timeline">
        {rows.map(([l, t, sub]) => (
          <li key={l} className={poll.head >= t.block ? "done" : ""}>
            <b>{l}</b>
            <a className="mono small" href={tx(t)}>{sub ?? "block " + n(t.block)} ↗</a>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- the voting desk (real cryptography in this tab)

const STEPS = [
  ["seal", "Encrypt in this tab", "TFHE (tfhe-rs 1.8.2 WASM) under Diana’s network key"],
  ["attest", "Coprocessor attests the ciphertext", "ML-DSA-87, key pinned in the executor contract"],
  ["sign", "Sign the contract’s ballot digest", "fresh ML-DSA-87 key made in this tab"],
  ["ask", "Ask Diana whether it would count", "eth_call: nothing is sent, nothing is paid"],
];

function Desk({ poll, relayer }) {
  const [choice, setChoice] = useState(null);
  const [run, setRun] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setupMissing = !RELAYER_URL;
  const relayerDown = relayer === null;
  async function go() {
    setBusy(true); setError(""); setRun({});
    let step = "seal";
    try {
      const who = await visitor();
      const sealed = await sealChoice(choice);
      setRun((r) => ({ ...r, who, seal: sealed }));
      step = "attest";
      const att = await attestBallot(sealed, who.address);
      if (!att.ok) throw new Error("The coprocessor’s ML-DSA-87 attestation did not verify against the key hash pinned on chain.");
      setRun((r) => ({ ...r, attest: att }));
      step = "sign";
      const signed = await signBallot(att.handle, who);
      if (!signed.ok) throw new Error("The ballot signature did not verify.");
      setRun((r) => ({ ...r, sign: signed }));
      step = "ask";
      const verdict = await chainVerdict(att, signed, who);
      setRun((r) => ({ ...r, ask: verdict }));
    } catch (e) {
      setRun((r) => ({ ...r, failed: step }));
      setError(e.shortMessage ?? e.message);
    } finally {
      setBusy(false);
    }
  }
  const { e, labels } = poll;
  const v = run.ask;
  return (
    <div className="desk">
      <div className="desk-head">
        <h3>Cast your vote</h3>
        <span className="muted small">as a throwaway voter made in this tab</span>
      </div>
      {setupMissing ? (
        <div className="state state-setup"><b>Setup required</b><p>The Diana deployment record has no relayer URL, so this desk cannot fetch the network key.</p></div>
      ) : (
        <>
          <div className="choices" role="radiogroup" aria-label="Choose an option">
            {labels.map((l, i) => (
              <button key={l} role="radio" aria-checked={choice === i} className="choice" onClick={() => setChoice(i)} disabled={busy}>
                <span className="opt-key">{letter(i)}</span><span>{l}</span>
              </button>
            ))}
          </div>
          {relayerDown && <p className="warn" role="status">The Diana relayer did not answer its status check. Sealing may fail; the error will say why.</p>}
          <button className="btn btn-wide" onClick={go} disabled={choice === null || busy}>
            {busy ? "Working…" : choice === null ? "Choose an option first" : `Seal and sign “${labels[choice]}”`}
          </button>
          <ol className="checklist" aria-live="polite">
            {STEPS.map(([k, title, sub], i) => {
              const done = run[k], failed = run.failed === k, active = busy && !done && !failed && STEPS.slice(0, i).every(([p]) => run[p]);
              return (
                <li key={k} className={done ? "ok" : failed ? "bad" : active ? "now" : ""}>
                  <span className="tick" aria-hidden="true">{done ? "✓" : failed ? "!" : i + 1}</span>
                  <div>
                    <b>{title}</b><small>{sub}</small>
                    {k === "seal" && done && <code>{n(done.bytes)} bytes in {n(done.ms)} ms · network key {n(done.keyBytes)} B</code>}
                    {k === "attest" && done && <code>handle {short(done.handle, 8)} · signature {n(done.sigBytes)} B · key matches the executor pin</code>}
                    {k === "sign" && done && <code>ballotDigest {short(done.digest, 8)} · signature {n(done.sigBytes)} B in {n(done.ms)} ms · verified</code>}
                    {k === "ask" && done && <code>{done.accepted ? "Diana would accept this ballot" : `Diana answered ${done.name ?? done.message}`}</code>}
                  </div>
                </li>
              );
            })}
          </ol>
          {error && <div className="state state-error" role="alert"><b>That step failed</b><p>{error}</p></div>}
          {v && (
            <div className={"verdict " + (v.accepted ? "verdict-ok" : "")}>
              {v.name === "VotingClosed" ? (
                <p><b>Diana refused it with VotingClosed.</b> Poll #{String(POLL_ID)} closed at block {n(e.closesAt)}, and the chain says so for your ballot too. Everything before this step was real: your choice was encrypted here, attested by the Diana coprocessor and signed with ML-DSA-87.</p>
              ) : v.name === "NotYourChainKey" ? (
                <p><b>Diana refused it with NotYourChainKey.</b> A counted ballot must be signed by the sender’s registered QoreChain ML-DSA-87 key; this tab’s key is not registered.</p>
              ) : v.accepted ? (
                <p><b>Diana would accept this ballot.</b> Submitting it needs a funded QoreChain account.</p>
              ) : (
                <p><b>Diana refused it{v.name ? " with " + v.name : ""}.</b> {v.message}</p>
              )}
              <p className="muted small">To cast a counted ballot you need a funded QoreChain account with a registered ML-DSA-87 key and an open poll. The full voting flow runs against a local chain: see <a href="/docs/api">the API guide</a>.</p>
            </div>
          )}
          {run.who && <p className="muted small mono">voter {short(run.who.address, 4)} · ML-DSA-87 key {short(run.who.pkHash, 4)} · discarded when you leave</p>}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- register: the refused peeks, live

function Register({ poll }) {
  const [checks, setChecks] = useState(null);
  const [busy, setBusy] = useState(false);
  const organiser = poll.e.organiser;
  async function run() {
    setBusy(true);
    const handle = poll.tallies[0];
    const atClose = BigInt(lastBallotBlock);
    const [priv, pubReq, now] = await Promise.all([
      peek("private", handle, organiser, atClose),
      peek("public", handle, organiser, atClose),
      peek("private", handle, organiser, BigInt(poll.head)),
    ]);
    setChecks([
      { when: `Block ${n(lastBallotBlock)} · all ${String(poll.e.ballots)} ballots in, poll open`, what: "Organiser asks for the running count privately", r: priv },
      { when: `Block ${n(lastBallotBlock)} · poll open`, what: "Organiser asks to publish the running count", r: pubReq },
      { when: `Block ${n(poll.head)} · now`, what: "Organiser asks for the count privately", r: now },
    ]);
    setBusy(false);
  }
  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section id="register" className="band">
      <div className="wrap section split">
        <div>
          <img className="register-art" src="/art/3d/register-book.webp" width="160" height="160" alt="A blue glass register book lit from inside by a square lattice" loading="lazy" />
          <p className="eyebrow">The register</p>
          <h2 className="h2">{String(poll.e.ballots)} ballots, <em>counts hidden.</em></h2>
          <p className="lede">
            The contract keeps one encrypted count per option. Here, this page asks Diana right now, as the organiser’s own
            address, to open a count. Two checks replay the chain at block {n(lastBallotBlock)}, when all five ballots were in and
            the poll was still open.
          </p>
          <div className="handles">
            <span className="muted small">Encrypted count handles, read now</span>
            {poll.tallies.map((h, i) => (
              <div key={h} className="handle"><span className="opt-key">{letter(i)}</span><code title={h}>{short(h, 12)}</code></div>
            ))}
          </div>
        </div>
        <div className="card peek-card">
          <div className="card-head">
            <h3>Organiser peek attempts</h3>
            <button className="btn btn-small btn-ghost" onClick={run} disabled={busy}>{busy ? "Asking…" : "Ask again"}</button>
          </div>
          {!checks ? (
            <p className="state" role="status"><span className="spinner" aria-hidden="true" /> Asking the Fhish oracle on Diana…</p>
          ) : (
            <ul className="peeks">
              {checks.map((c) => (
                <li key={c.when + c.what}>
                  <div><small className="muted">{c.when}</small><b>{c.what}</b><code className="small">{c.r.method}()</code></div>
                  <span className={"verdict-tag " + (c.r.refused ? "tag-red" : "tag-amber")}>{c.r.refused ? c.r.name : c.r.name ? c.r.name : "accepted"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="note">
            Each line is an <code>eth_call</code> to the oracle at <a className="mono" href={addr(deployment.fhish.oracle)}>{short(deployment.fhish.oracle, 4)}</a>,
            from <a className="mono" href={addr(organiser)}>{short(organiser, 4)}</a>. NotAllowed: the organiser is not on the count’s access list.
            NotPubliclyDecryptable: a count can only be published after close.
          </p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- reveal

function Reveal({ poll }) {
  const { labels, results, counts, e } = poll;
  return (
    <section id="reveal" className="wrap section">
      <div className="section-head">
        <div>
          <p className="eyebrow">Close and threshold reveal</p>
          <h2 className="h2">Two of three keys, <em>or nothing opens.</em></h2>
          <p className="lede">
            At close the contract requests one public decryption per option. Each Fhish committee node holds two of three key
            shares, so no single node can decrypt. A count settles only when two nodes sign it with ML-DSA-87 and the oracle
            checks both signatures on chain.
          </p>
        </div>
        <img className="section-art" src="/art/3d/threshold-disc.webp" width="220" height="220" alt="A blue glass disc split in three pieces, two lit from inside" loading="lazy" />
      </div>
      {!e.finalised ? (
        <div className="state">{e.closed ? "The poll is closed; the committee is signing the counts open." : `The counts open after block ${n(e.closesAt)}.`}</div>
      ) : (
        <div className="reveal-grid">
          {labels.map((l, i) => {
            const c = counts.find((x) => x.option === i);
            return (
              <article className="card reveal" key={l}>
                <div className="reveal-top"><span className="opt-key">{letter(i)}</span><span>{l}</span></div>
                <b className="reveal-n">{results[i]}<small> {results[i] === 1 ? "vote" : "votes"}</small></b>
                {c ? (
                  <>
                    <div className="chips">{[0, 1, 2].map((k) => <span key={k} className={"chip " + (c.onChain.signers.includes(k) ? "on" : "")}>Node {k}{c.onChain.signers.includes(k) ? " signed" : ""}</span>)}</div>
                    <dl className="kv">
                      <div><dt>Oracle request</dt><dd className="mono">#{c.request}</dd></div>
                      <div><dt>On-chain plaintext</dt><dd className="mono">{c.onChain.plaintext}</dd></div>
                      <div><dt>Receipt hash</dt><dd className="mono" title={c.onChain.receiptHash}>{short(c.onChain.receiptHash, 6)}</dd></div>
                    </dl>
                    <div className="row-links">
                      <a href={"?receipt=" + c.transaction.hash}>Decode the event</a>
                      <a href={tx(c.transaction)}>Block {n(c.transaction.block)} ↗</a>
                    </div>
                  </>
                ) : <p className="muted">No settlement record for this option.</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- receipts

function Receipts() {
  const [q, setQ] = useState("");
  const valid = /^0x[0-9a-fA-F]{64}$/.test(q.trim());
  const rows = voters.map((v) => [v, proof.receipts?.[v]]).filter(([, r]) => r);
  return (
    <section id="receipts" className="band">
      <div className="wrap section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Open my ballot</p>
            <h2 className="h2">Only you can read <em>your own ballot.</em></h2>
            <p className="lede">
              A voter asks the oracle to open their own ballot. Two committee nodes each seal their partial decryption to the
              voter’s registered QoreSeal key (ML-KEM-1024 + X25519), so only that voter’s browser can open and combine them.
              The request is public; the choice never is.
            </p>
          </div>
          <img className="section-art" src="/art/3d/receipt.webp" width="220" height="220" alt="An opened white envelope with a glowing blue glass receipt card rising out of it" loading="lazy" />
        </div>
        {rows.length === 0 ? (
          <div className="state">No voter receipts are recorded for this poll yet.</div>
        ) : (
          <div className="table-wrap card flush">
            <table className="table">
              <caption className="sr">Private receipt requests by the five voters</caption>
              <thead><tr><th>Voter</th><th>Request</th><th>Envelopes verified</th><th>Client check</th><th>Transaction</th></tr></thead>
              <tbody>
                {rows.map(([v, r]) => (
                  <tr key={v}>
                    <td data-label="Voter"><a className="addr" href={addr(r.voter ?? proof.ballots[v]?.address)}>{short(r.voter ?? proof.ballots[v]?.address, 4)} ↗</a></td>
                    <td data-label="Request" className="mono">#{r.request}</td>
                    <td data-label="Envelopes verified">{r.verifiedNodes?.map((k) => <span key={k} className="chip on">Node {k}</span>)}</td>
                    <td data-label="Client check">{r.matched ? <span className="verdict-tag tag-green">Matched</span> : <span className="verdict-tag tag-red">No match</span>}</td>
                    <td data-label="Transaction"><span className="cell-links"><a href={"?receipt=" + r.transaction.hash}>Decode</a><a className="mono" href={tx(r.transaction)}>{n(r.transaction.block)} ↗</a></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="note">“Matched” is each voter client’s own report: it opened both envelopes, recovered its choice and compared it with what it cast. The choice itself is not published here or on chain.</p>
        <form className="lookup" onSubmit={(ev) => { ev.preventDefault(); if (valid) location.search = "?receipt=" + q.trim(); }}>
          <label htmlFor="rx">Look up a receipt transaction</label>
          <div className="lookup-row">
            <input id="rx" className="input mono" placeholder="0x… EVM transaction hash" value={q} onChange={(ev) => setQ(ev.target.value)} spellCheck="false" autoComplete="off" />
            <button className="btn" disabled={!valid}>Decode</button>
          </div>
          {q && !valid && <small className="muted">A transaction hash is 0x followed by 64 hex characters.</small>}
        </form>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- verify

function Verify({ poll, relayer }) {
  const f = deployment.fhish;
  const rows = [
    ["SecretTally", deployment.tally, deployment.deployment],
    ["Fhish executor", f.executor],
    ["Decryption oracle", f.oracle],
    ["Committee", f.committee],
    ["Settlement", f.settlement],
    ["QoreSeal key registry", f.sealKeys],
  ];
  return (
    <section id="verify" className="wrap section">
      <div className="section-head">
        <div>
          <p className="eyebrow">Verify on the explorer</p>
          <h2 className="h2">Don’t trust this page. <em>Check it.</em></h2>
          <p className="lede">Everything above is read from Diana’s RPC as you load the page. These are the contracts it reads and the transactions it links; open any of them on the QoreChain explorer (choose Testnet).</p>
        </div>
      </div>
      <div className="verify-grid">
        <div className="card flush">
          <ul className="kvlist">
            {rows.map(([k, a, t]) => (
              <li key={k}>
                <span>{k}</span>
                <a className="mono" href={addr(a)}>{short(a, 8)} ↗</a>
                {t && <a className="small" href={tx(t)}>deployed at block {n(t.block)} ↗</a>}
              </li>
            ))}
            <li><span>Runtime code hash</span><code className="mono small" title={deployment.runtimeCodeHash}>{short(deployment.runtimeCodeHash, 10)}</code></li>
            <li><span>Network</span><span className="mono">qorechain-diana · EVM chain {deployment.chainId}</span></li>
          </ul>
        </div>
        <div className="card">
          <div className="card-head"><h3>What it cost</h3></div>
          <p className="big mono">{deployment.budget?.debitQor} <small>test QOR</small></p>
          <p className="muted small">Sponsored by the Fhish deployer for the whole run: funding, key registration, deployment, both polls, ballots and receipts.</p>
          <div className="card-head"><h3>Hosted relayer</h3></div>
          {relayer === undefined ? <p className="muted small">Checking…</p> : relayer ? (
            <p className="small"><span className="verdict-tag tag-green">Online</span> {n(relayer.ops)} encrypted ops, {n(relayer.batches)} batches settled · <a className="mono" href={RELAYER_URL + "/status"}>status ↗</a></p>
          ) : (
            <p className="small"><span className="verdict-tag tag-red">No answer</span> The voting desk needs it; the poll data above does not.</p>
          )}
          <div className="row-links">
            <a href="/docs/verify">Verify step by step</a>
            <a href={REPO + "/blob/main/docs/proof/diana-e2e.json"}>Run transcript ↗</a>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- one oracle receipt, decoded from the chain

const eventsAbi = parseAbi([
  "event DecryptionSettled(uint256 indexed id,bytes32 indexed handle,uint64 plaintext,bytes32 ctDigest,uint64 batchId,uint256 signers,bytes32 receiptHash)",
  "event UserDecryptionRequested(uint256 indexed id,bytes32 indexed handle,address indexed user,bytes32 kemKeyHash)",
]);

function ReceiptPage({ hash }) {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error("That is not a transaction hash (0x followed by 64 hex characters).");
      if ((await pub.getChainId()) !== deployment.chainId) throw new Error("The RPC answered for the wrong chain.");
      const rc = await pub.getTransactionReceipt({ hash });
      if (rc.status !== "success") throw new Error("This transaction reverted on Diana.");
      const [event] = parseEventLogs({ abi: eventsAbi, logs: rc.logs.filter((l) => l.address.toLowerCase() === deployment.fhish.oracle.toLowerCase()), strict: true });
      if (!event) throw new Error("This transaction has no Fhish oracle event: it is not a count or a ballot receipt.");
      return { event, block: Number(rc.blockNumber) };
    })().then((r) => live && setState({ r }), (e) => live && setState({ error: e.shortMessage ?? e.message }));
    return () => { live = false; };
  }, [hash, attempt]);
  const { r, error } = state;
  const a = r?.event.args;
  const settled = r?.event.eventName === "DecryptionSettled";
  const record = [...(deployment.election.counts ?? []).map((c) => c.transaction), ...(deployment.election.receipts ?? [])].find((x) => x.hash === hash);
  const option = deployment.election.counts?.find((c) => c.transaction.hash === hash)?.option;
  return (
    <main id="main" className="wrap section receipt-page">
      <a className="back" href="/#reveal">← Back to the poll</a>
      <div className="card receipt-card">
        {error ? (
          <div className="state state-error" role="alert">
            <b>Receipt unavailable</b><p>{error}</p>
            <button className="btn btn-small" onClick={() => (setState({}), setAttempt((x) => x + 1))}>Try again</button>
          </div>
        ) : !r ? (
          <p className="state" role="status"><span className="spinner" aria-hidden="true" /> Reading the oracle event from Diana…</p>
        ) : (
          <>
            <div className="prop-meta">
              <span className={"badge " + (settled ? "badge-final" : "badge-open")}>{settled ? "Threshold count" : "Private ballot request"}</span>
              <span className="mono muted">Block {n(r.block)}</span>
            </div>
            <h1 className="h2">{settled ? <>Count {option !== undefined ? `for option ${letter(option)} ` : ""}<em>signed open</em></> : <>A voter asked to <em>open their ballot</em></>}</h1>
            <dl className="kv kv-wide">
              <div><dt>Oracle event</dt><dd className="mono">{r.event.eventName}</dd></div>
              <div><dt>Request</dt><dd className="mono">#{String(a.id)}</dd></div>
              {settled ? (
                <>
                  <div><dt>Accepted count</dt><dd className="mono">{String(a.plaintext)}</dd></div>
                  <div><dt>Committee signatures</dt><dd>{[0, 1, 2].filter((i) => (a.signers >> BigInt(i)) & 1n).map((i) => <span key={i} className="chip on">Node {i}</span>)}</dd></div>
                  <div><dt>Ciphertext digest</dt><dd className="mono">{a.ctDigest}</dd></div>
                  <div><dt>Receipt hash</dt><dd className="mono">{a.receiptHash}</dd></div>
                </>
              ) : (
                <>
                  <div><dt>Voter</dt><dd className="mono">{a.user}</dd></div>
                  <div><dt>Encrypted ballot handle</dt><dd className="mono">{a.handle}</dd></div>
                  <div><dt>Recipient key (ML-KEM-1024) hash</dt><dd className="mono">{a.kemKeyHash}</dd></div>
                </>
              )}
            </dl>
            <div className="row-links">
              {record && <a href={tx(record)}>Open in the QoreChain explorer ↗</a>}
              <a href={addr(deployment.fhish.oracle)}>Oracle contract ↗</a>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
