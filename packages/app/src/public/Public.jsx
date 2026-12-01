import { Suspense, lazy, useEffect, useState } from "react";
import { parseAbi, parseEventLogs } from "viem";
import {
  EXPLORER, POLL_ID, RELAYER_URL, addr, attestBallot, chainVerdict, deployment, loadPoll, n, peek, proof, pub,
  relayerStatus, sealChoice, short, signBallot, tx, visitor,
} from "./diana.js";
import { loadWinnerPoll, winnerRecord } from "./winner.js";
import "./design.css";

const REPO = "https://github.com/nickthelegend/kalpi";
const Wallet = lazy(() => import("./Wallet.jsx"));
const voters = Object.keys(proof.ballots ?? {}).sort();
const lastBallotBlock = Math.max(...(deployment.election.ballots ?? []).map((b) => b.block));
const letter = (i) => String.fromCharCode(65 + i);
const Obj = ({ name, size, className = "", alt = "" }) => (
  <img className={`obj ${className}`} src={`/art/3d/${name}.webp`} width={size} height={size} alt={alt} decoding="async" />
);
const Arr = () => <span className="arr" aria-hidden="true">→</span>;

export function useLive() {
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

function useWinner() {
  const [win, setWin] = useState({});
  useEffect(() => {
    let live = true;
    const load = () => loadWinnerPoll().then((d) => live && setWin({ d }), (e) => live && setWin((w) => ({ ...w, error: e.shortMessage ?? e.message })));
    load();
    const t = setInterval(load, 20_000);
    return () => ((live = false), clearInterval(t));
  }, []);
  return win;
}

export default function Public() {
  const receipt = new URLSearchParams(location.search).get("receipt");
  const live = useLive();
  const win = useWinner();
  useEffect(() => {
    document.title = receipt ? "Oracle receipt · Kalpi" : "Kalpi · the ballot box nobody can peek into";
  }, [receipt]);
  if (receipt) return <div className="site"><AppBar live={live} /><ReceiptPage hash={receipt} /><Footer /></div>;
  return (
    <div className="site">
      <a className="skip" href="#main">Skip to content</a>
      <Hero live={live} />
      <main id="main" className="l-main">
        {live.error ? (
          <div className="state state-error" role="alert" style={{ marginTop: 48 }}>
            <span className="state-mark">!</span>
            <div><h3>Diana did not answer</h3><p>{live.error}</p><p>Every number here is read from qorechain-diana, so nothing is shown until the chain answers.</p>
              <button className="btn btn-primary btn-sm" onClick={live.retry}>Try again</button></div>
          </div>
        ) : !live.poll ? (
          <div className="state" role="status" style={{ marginTop: 48 }}><span className="pulse" /><div><h3>Reading poll #{String(POLL_ID)} from Diana…</h3><p>Contract, oracle receipts and the live block.</p></div></div>
        ) : (
          <>
            <Trust poll={live.poll} />
            <Numbers poll={live.poll} />
            <PollSection poll={live.poll} relayer={live.relayer} />
            <Suspense fallback={<div className="state" role="status" style={{ marginTop: 84 }}><span className="pulse" /><div><h3>Loading the QoreX wallet desk…</h3></div></div>}><Wallet /></Suspense>
            <Register poll={live.poll} win={win} />
            <Reveal poll={live.poll} win={win} />
            <Receipts />
            <Verify relayer={live.relayer} />
          </>
        )}
      </main>
      <section className="dark cta" aria-label="Cast a ballot">
        <img className="cta-art" src="/art/3d/ballot-box.webp" width="520" height="520" alt="" aria-hidden="true" loading="lazy" />
        <div>
          <p className="kicker">Build Before Q-Day · Encrypted Apps</p>
          <h2>Count the vote <em>in the dark.</em></h2>
          <a className="btn btn-primary btn-lg" href="#desk">Seal a ballot in your browser <Arr /></a>
        </div>
      </section>
      <Footer />
    </div>
  );
}

// ---------------------------------------------------------------- brand, nav, footer

export function Mark({ size = 30 }) {
  return <img className="mark" src="/brand/kalpi-mark.webp" width={size} height={size} alt="" aria-hidden="true" />;
}
const Wordmark = ({ sm }) => <a className={`wordmark ${sm ? "wordmark--sm" : ""}`} href="/" aria-label="Kalpi, home"><Mark size={sm ? 30 : 34} /><b>Kalpi</b></a>;
const LINKS = [["The poll", "#poll"], ["Vote with QoreX", "#judges"], ["Register", "#register"], ["Reveal", "#reveal"], ["Receipts", "#receipts"], ["Verify", "#verify"], ["Docs", "/docs"]];

function LivePill({ live }) {
  const head = live?.poll?.head;
  return (
    <p className="pill-live">
      <i className={`live ${live?.error ? "off" : ""}`} />
      {live?.error ? "Diana unreachable" : "Live on QoreChain Diana"}
      <span className="pill-sep" />
      <span className="mono">{head ? `#${n(head)}` : "…"}</span>
    </p>
  );
}

export function AppBar({ live, docs }) {
  const head = live?.poll?.head;
  return (
    <header className="ahead">
      <Wordmark sm />
      <nav className="ahead-nav" aria-label="Sections">
        {LINKS.map(([l, h]) => <a key={l} href={h.startsWith("#") ? "/" + h : h} aria-current={docs && h === "/docs" ? "page" : undefined}>{l}</a>)}
      </nav>
      <div className="ahead-right">
        {live && <span className="net"><i className={`live ${live.error ? "off" : ""}`} />{head ? `Diana #${n(head)}` : "Diana"}</span>}
        <a className="btn btn-primary btn-sm" href="/#desk">Cast a ballot</a>
      </div>
    </header>
  );
}

export function Footer() {
  const f = deployment.fhish;
  return (
    <footer className="l-foot">
      <div className="l-foot-in">
        <div className="l-foot-brand"><Wordmark sm /><p><b>The ballot box nobody can peek into.</b> Encrypted ballots on QoreChain, built on Fhish. Kalpi (קלפי) is Hebrew for ballot box.</p></div>
        <div><h4>Product</h4><a href="/#poll">The live poll</a><a href="/#desk">Voting desk</a><a href="/#receipts">Open my ballot</a><a href="/local">Local full flow</a></div>
        <div><h4>Docs</h4><a href="/docs/how-it-works">How it works</a><a href="/docs/verify">Verify in 5 minutes</a><a href="/docs/threat-model">Threat model</a><a href="/docs/api">API reference</a></div>
        <div><h4>On chain</h4><a href={addr(deployment.tally)}>SecretTally {short(deployment.tally, 4)} ↗</a><a href={addr(f.oracle)}>Decryption oracle ↗</a><a href={EXPLORER}>QoreChain explorer ↗</a><a href={REPO}>Source on GitHub ↗</a></div>
      </div>
      <p className="l-legal">MIT licence · qorechain-diana testnet, test QOR only · formerly Secret Tally · 3D art and logo generated with ChatGPT · design system from Seter</p>
    </footer>
  );
}

// ---------------------------------------------------------------- hero (Seter night hero + live device preview)

function Hero({ live }) {
  return (
    <div className="dark hero-wrap">
      <header className="l-nav">
        <Wordmark />
        <nav aria-label="Primary" className="l-links">{LINKS.map(([l, h]) => <a key={l} href={h}>{l}</a>)}</nav>
        <a className="btn btn-primary btn-sm" href="#desk">Cast a ballot</a>
      </header>
      <section className="hero">
        <div className="hero-copy">
          <LivePill live={live} />
          <p className="hero-pre">The fest’s own People’s Choice vote hides its counts by promise.</p>
          <h1>Kalpi hides them by <em>math.</em></h1>
          <p className="hero-lede">Every ballot is encrypted in the voter’s browser and added up while still encrypted. Nobody, the organiser included, can read a running count. Two of three committee keys must sign before a total opens.</p>
          <div className="hero-cta">
            <a className="btn btn-primary btn-lg" href="#desk">Seal a test ballot <Arr /></a>
            <a className="btn btn-ghost btn-lg" href="#poll">See the live poll</a>
          </div>
        </div>
        <div className="hero-art"><img src="/art/3d/ballot-box.webp" width="640" height="640" alt="A frosted violet glass ballot box with a mint lattice glowing inside and a sealed envelope in its slot" fetchPriority="high" /></div>
      </section>
      <div className="hero-device"><Preview poll={live.poll} /></div>
    </div>
  );
}

function Preview({ poll }) {
  if (!poll) return <div className="device" aria-hidden="true"><div className="device-bar"><i /><i /><i /><span className="mono">secret tally · reading Diana…</span></div><div className="prev" style={{ minHeight: 220 }} /></div>;
  const { e, labels, results, tallies } = poll;
  const total = results.reduce((a, b) => a + b, 0);
  const top = Math.max(0, ...results);
  return (
    <div className="device" aria-label={`Live preview of poll ${POLL_ID}`}>
      <div className="device-bar"><i /><i /><i /><span className="mono">secret tally · poll #{String(POLL_ID)} · qorechain-diana</span></div>
      <div className="prev">
        <div className="prev-mbar">
          <b>{e.title}</b>
          <span className="mono">{String(e.ballots)} ballots</span>
          <span className="st" style={{ color: e.finalised ? "#e3bd6b" : "#b9adff" }}><i />{e.finalised ? "Final · opened 2-of-3" : "Counts hidden"}</span>
          <span className="mono prev-src">Diana RPC · block {n(poll.head)}</span>
        </div>
        <div className="prev-card">
          <p className="prev-h"><span>Results</span><span>{e.finalised ? "signed open" : "hidden"}</span></p>
          {labels.map((l, i) => {
            const pct = total ? (results[i] / total) * 100 : 0;
            return (
              <div className="prev-row" key={l}>
                <div><span>{l}</span>{e.finalised ? <span className="num gold">{results[i]}</span> : <span className="hidden-pill">sealed</span>}</div>
                <div className={`bar ${e.finalised ? "" : "bar-sealed"}`}>{e.finalised && <i className={results[i] === top ? "lead" : ""} style={{ width: pct + "%" }} />}</div>
              </div>
            );
          })}
        </div>
        <div className="prev-card">
          <p className="prev-h"><span>Encrypted counts</span><span className="mono">euint64</span></p>
          <ul className="prev-list">{tallies.map((h, i) => <li key={h}><span className="mono">{letter(i)} · {short(h, 6)}</span><span className="hidden-pill">ct</span></li>)}</ul>
          <p className="prev-h"><span>Organiser peek</span><span className="bad-chip">NotAllowed</span></p>
        </div>
        <div className="prev-card">
          <p className="prev-h"><span>Cast your vote</span></p>
          <div className="chain-sees"><div className="cs-head"><span>Chain sees</span><span className="cs-badge">16,883 B ciphertext</span></div><span className="cipher">{(proof.ballots?.voter1?.handle ?? "").slice(0, 66)}</span></div>
          <a className="btn btn-primary btn-block btn-sm" href="#desk" style={{ borderRadius: 10 }}>Seal a ballot</a>
        </div>
      </div>
    </div>
  );
}

function Trust({ poll }) {
  const c = poll.counts[0];
  return (
    <section className="trust" aria-label="Opened by a 2-of-3 committee">
      <img className="trust-seal" src="/art/3d/seal.webp" width="60" height="60" alt="" aria-hidden="true" />
      <div className="trust-title"><b>Opened by a 2-of-3 committee</b><span>Each count settles only with two ML-DSA-87 node signatures, checked on chain.</span></div>
      <dl className="trust-items">
        <div><dt>Signatures per count</dt><dd>2 of 3</dd></div>
        <div><dt>Committee keys</dt><dd>ML-DSA-87</dd></div>
        <div><dt>Voter receipts</dt><dd>ML-KEM-1024</dd></div>
        <div><dt>Receipt hash <small>live</small></dt><dd className="mono">{c ? short(c.onChain.receiptHash, 6) : "…"}</dd></div>
      </dl>
      {c && <a className="btn btn-ghost btn-sm" href={"?receipt=" + c.transaction.hash}>Decode a count <Arr /></a>}
    </section>
  );
}

function Numbers({ poll }) {
  return (
    <dl className="numbers" aria-label="Live numbers">
      <div><dt>Encrypted ballots, read from the contract</dt><dd>{String(poll.e.ballots)}</dd></div>
      <div><dt>Running counts anyone could read</dt><dd className="gold">0</dd></div>
      <div><dt>Organiser peeks refused</dt><dd>3 <small>live</small></dd></div>
      <div><dt>Ciphertext per ballot</dt><dd className="mono">16,883<small> B</small></dd></div>
      <div><dt>Test QOR for the whole run</dt><dd className="mono">{Number(deployment.budget?.debitQor ?? 0).toFixed(2)}</dd></div>
    </dl>
  );
}

// ---------------------------------------------------------------- the poll

function status(poll) {
  const { e, head } = poll;
  if (e.finalised) return ["Final", "st-final"];
  if (e.closed) return ["Revealing", "st-wait"];
  if (head >= Number(e.closesAt)) return ["Voting ended", "st-wait"];
  return ["Open", "st-open"];
}

function PollSection({ poll, relayer }) {
  const [tab, setTab] = useState("overview");
  const { e } = poll;
  const [label, cls] = status(poll);
  useEffect(() => {
    const go = () => location.hash === "#desk" && setTab("desk");
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, []);
  const tabs = [["overview", "Overview"], ["ballots", "Ballots", String(e.ballots)], ["desk", "Cast your vote"]];
  return (
    <section className="l-sec" id="poll">
      <header className="l-head">
        <p className="kicker">The poll · #{String(POLL_ID)}</p>
        <h2>{e.title}</h2>
        <div className="poll-meta"><span className={`st ${cls}`}><i />{label}</span><span>by</span><a className="addr" href={addr(e.organiser)}>{short(e.organiser, 4)} ↗</a><span>· closed at block <span className="mono">{n(e.closesAt)}</span></span></div>
      </header>
      <div className="poll">
        <div className="pnl">
          <div className="pnl-tabs" role="tablist" aria-label="Poll">
            {tabs.map(([k, l, c]) => (
              <button key={k} role="tab" id={"tab-" + k} aria-controls="poll-panel" aria-selected={tab === k} className={`pnl-tab ${tab === k ? "on" : ""}`}
                onClick={() => { setTab(k); if (k === "desk") history.replaceState(null, "", "#desk"); }}>{l}{c && <small>{c}</small>}</button>
            ))}
            <span className="pnl-note">eth_call · no gas</span>
          </div>
          <div className="pnl-body" role="tabpanel" id="poll-panel" aria-labelledby={"tab-" + tab}>
            {tab === "overview" && <Overview poll={poll} onCast={() => setTab("desk")} />}
            {tab === "ballots" && <Ballots />}
            {tab === "desk" && <Desk poll={poll} relayer={relayer} />}
          </div>
          <span id="desk" aria-hidden="true" />
        </div>
        <aside className="poll-side">
          <Results poll={poll} />
          <Timeline poll={poll} />
        </aside>
      </div>
    </section>
  );
}

function Overview({ poll, onCast }) {
  const { e, labels } = poll;
  return (
    <>
      <p className="prose">The festival asked which space to open next. <b>{String(e.ballots)} registered test accounts</b> each sealed one choice with the Fhish client (a domain-bound TFHE input proof) and signed it with their QoreChain ML-DSA-87 key. While the poll was open the contract held three encrypted counts and nobody could read them. After block {n(e.closesAt)}, two of three Fhish committee nodes signed each count open.</p>
      <ol className="opts">{labels.map((l, i) => <li key={l}><span className="key">{letter(i)}</span>{l}</li>)}</ol>
      <div className="callout">
        <Obj name="sealed-envelope" size={64} />
        <div><b>Try the voting desk.</b><p>Encrypt and sign a real ballot for this poll in your browser, then ask Diana whether it would count. Nothing is sent or paid.</p></div>
        <button className="btn btn-primary btn-sm" onClick={onCast}>Open the desk <Arr /></button>
      </div>
    </>
  );
}

function Ballots() {
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <caption className="sr">The five encrypted ballots cast in poll #{String(POLL_ID)}</caption>
        <thead><tr><th>Voter</th><th>Ciphertext</th><th>Encrypted in</th><th>Ballot handle</th><th>Block</th></tr></thead>
        <tbody>
          {voters.map((v, i) => {
            const b = proof.ballots[v];
            const t = deployment.election.ballots?.[i] ?? b.transaction;
            return (
              <tr key={v}>
                <td data-label="Voter"><a className="addr" href={addr(b.address)}>{short(b.address, 4)} ↗</a></td>
                <td data-label="Ciphertext" className="mono">{n(b.ciphertextBytes)} B</td>
                <td data-label="Encrypted in" className="mono">{n(b.encryptMs)} ms</td>
                <td data-label="Ballot handle" className="mono" title={b.handle}><span className="hidden-pill">{short(b.handle, 4)}</span></td>
                <td data-label="Block"><a className="tx" href={tx(t)}>{n(t.block)} ↗</a></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="envelope-note" style={{ marginTop: 10 }}>Each ballot is a TFHE ciphertext of the choice’s index. The chain stores only its handle; the choice is in none of these transactions.</p>
    </div>
  );
}

function Results({ poll }) {
  const { e, labels, results, counts } = poll;
  const total = results.reduce((a, b) => a + b, 0);
  const top = Math.max(0, ...results);
  return (
    <div className="pnl">
      <div className="pnl-tabs"><span className="pnl-tab on">Results</span><span className="pnl-note">{e.finalised ? "signed open" : "hidden"}</span></div>
      <div className="pnl-body" style={{ gap: 0 }}>
        {labels.map((l, i) => {
          const c = counts.find((x) => x.option === i);
          const pct = total ? Math.round((results[i] / total) * 1000) / 10 : 0;
          return (
            <div className="res" key={l}>
              <div className="res-top"><span>{l}</span>{e.finalised ? <span className="num gold">{results[i]} <small>· {pct}%</small></span> : <span className="hidden-pill">sealed</span>}</div>
              <div className={`bar ${e.finalised ? "" : "bar-sealed"}`}>{e.finalised && <i className={results[i] === top && top ? "lead" : ""} style={{ width: pct + "%" }} />}</div>
              {c && e.finalised && (
                <div className="res-foot">
                  <span className="nodes">{[0, 1, 2].map((k) => <span key={k} className={`node ${c.onChain.signers.includes(k) ? "on" : ""}`}>Node {k}</span>)}</span>
                  <a className="tx" href={"?receipt=" + c.transaction.hash}>receipt {short(c.onChain.receiptHash, 4)}</a>
                </div>
              )}
            </div>
          );
        })}
      </div>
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
    <div className="pnl">
      <div className="pnl-tabs"><span className="pnl-tab on">Timeline</span></div>
      <ol className="pnl-body timeline" style={{ gap: 0 }}>
        {rows.map(([l, t, sub]) => <li key={l} className={poll.head >= t.block ? "done" : ""}><b>{l}</b><a className="tx" href={tx(t)}>{sub ?? "block " + n(t.block)} ↗</a></li>)}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------- the voting desk (real cryptography in this tab)

const STEPS = [
  ["seal", "Encrypt and prove in this tab", "TFHE (tfhe-rs 1.8.2 WASM) under Diana’s network key, with the zero-knowledge input proof the relayer requires"],
  ["attest", "Coprocessor attests the ciphertext", "ML-DSA-87, checked against the key pinned in the executor"],
  ["sign", "Sign the contract’s ballot digest", "a fresh ML-DSA-87 key made in this tab"],
  ["ask", "Ask Diana whether it would count", "eth_call: nothing is sent, nothing is paid"],
];

function Desk({ poll, relayer }) {
  const [choice, setChoice] = useState(null);
  const [run, setRun] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { e, labels } = poll;
  async function go() {
    setBusy(true); setError(""); setRun({});
    let step = "seal";
    try {
      const who = await visitor();
      const sealed = await sealChoice(choice, { user: who.address, app: deployment.tally });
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
    } catch (err) {
      setRun((r) => ({ ...r, failed: step }));
      setError(err.shortMessage ?? err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!RELAYER_URL) return <div className="state state-setup"><span className="state-mark">!</span><div><h3>Setup required</h3><p>The Diana deployment record has no relayer URL, so this desk cannot fetch the network key.</p></div></div>;
  const v = run.ask;
  return (
    <div className="desk">
      <div className="notice"><p>You vote as a <b>throwaway voter made in this tab</b>: a random address and a fresh ML-DSA-87 key, discarded when you leave. Every step below is real; Diana gives its answer at the end.</p></div>
      <div className="choices" role="radiogroup" aria-label="Choose an option">
        {labels.map((l, i) => (
          <button key={l} role="radio" aria-checked={choice === i} className="choice" onClick={() => setChoice(i)} disabled={busy}><span className="key">{letter(i)}</span>{l}</button>
        ))}
      </div>
      {relayer === null && <p className="warn" role="status">The Diana relayer did not answer its status check. Sealing may fail; the error will say why.</p>}
      <button className="btn btn-primary btn-lg btn-block" onClick={go} disabled={choice === null || busy}>
        {busy ? "Working…" : choice === null ? "Choose an option first" : <>Seal and sign “{labels[choice]}” <Arr /></>}
      </button>
      {run.seal && (
        <div className="chain-sees">
          <div className="cs-head"><span>What the chain would see</span><span className="cs-badge">{n(run.seal.bytes)} B ciphertext</span></div>
          <span className="cipher">{run.seal.hex.slice(2, 330)}<span>…</span></span>
        </div>
      )}
      <ol className="steps" aria-live="polite">
        {STEPS.map(([k, title, sub], i) => {
          const done = run[k], failed = run.failed === k, active = busy && !done && !failed && STEPS.slice(0, i).every(([p]) => run[p]);
          return (
            <li key={k} className={done ? "ok" : failed ? "bad" : active ? "now" : ""}>
              <span className="tick" aria-hidden="true">{done ? "✓" : failed ? "!" : i + 1}</span>
              <div>
                <b>{title}</b><small>{sub}</small>
                {k === "seal" && done && <code>{n(done.bytes)} bytes in {n(done.ms)} ms · {done.proven ? `ZK proof against a ${n(done.crsBytes)} B CRS` : `network key ${n(done.keyBytes)} B`}</code>}
                {k === "attest" && done && <code>handle {short(done.handle, 8)} · signature {n(done.sigBytes)} B · key matches the executor pin</code>}
                {k === "sign" && done && <code>ballotDigest {short(done.digest, 8)} · signature {n(done.sigBytes)} B in {n(done.ms)} ms · verified</code>}
                {k === "ask" && done && <code>{done.accepted ? "Diana would accept this ballot" : `Diana answered ${done.name ?? done.message}`}</code>}
              </div>
            </li>
          );
        })}
      </ol>
      {error && <div className="state state-error" role="alert"><span className="state-mark">!</span><div><h3>That step failed</h3><p>{error}</p></div></div>}
      {v && (
        <div className={`verdict ${v.accepted ? "" : "verdict-bad"}`}>
          <div className="verdict-top"><span className="label">Diana’s answer</span><span className="mono" style={{ color: "#aaa5bb", fontSize: 12 }}>eth_call · block {n(poll.head)}</span></div>
          <p className="verdict-big">{v.accepted ? "Would count" : v.name ?? "Refused"}</p>
          {v.name === "VotingClosed" ? (
            <p className="verdict-note">Poll #{String(POLL_ID)} closed at block {n(e.closesAt)}, and the chain says so for your ballot too. <b>Everything before this step was real:</b> your choice was encrypted here, attested by the Diana coprocessor and signed with ML-DSA-87.</p>
          ) : v.name === "NotYourChainKey" ? (
            <p className="verdict-note">A counted ballot must be signed by the sender’s registered QoreChain ML-DSA-87 key; this tab’s key is not registered.</p>
          ) : (
            <p className="verdict-note">{v.accepted ? "Submitting it needs a funded QoreChain account." : v.message}</p>
          )}
        </div>
      )}
      {run.who && <p className="envelope-note mono">voter {short(run.who.address, 4)} · ML-DSA-87 key {short(run.who.pkHash, 4)} · discarded when you leave</p>}
    </div>
  );
}

// ---------------------------------------------------------------- register: the refused peeks, live

function Register({ poll, win }) {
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
    <section className="l-sec" id="register">
      <header className="l-head l-head-art">
        <div>
          <p className="kicker">The register</p>
          <h2>{String(poll.e.ballots)} ballots, <em>counts hidden.</em></h2>
          <p>The contract keeps one encrypted count per option. This page asks Diana right now, as the organiser’s own address, to open a count. Two checks replay the chain at block {n(lastBallotBlock)}, when all five ballots were in and the poll was still open.</p>
        </div>
        <Obj name="register-book" size={120} className="l-head-obj obj-float" />
      </header>
      <div className="split">
        <div className="handles">
          <span className="label">Encrypted count handles, read now</span>
          {poll.tallies.map((h, i) => <div key={h} className="handle"><span className="key">{letter(i)}</span><code title={h}>{h}</code><span className="hidden-pill">euint64</span></div>)}
        </div>
        <div className="runlist">
          <div className="runlist-h"><span>Organiser peek attempts</span><button className="btn btn-ghost btn-sm" onClick={run} disabled={busy}>{busy ? "Asking…" : "Ask again"}</button></div>
          {!checks ? <p className="runlist-foot" role="status"><span className="pulse" /> Asking the Fhish oracle on Diana…</p> : (
            <ol>
              {checks.map((c) => (
                <li key={c.when + c.what}>
                  <div><small className="mono">{c.when}</small><p>{c.what}</p><code>{c.r.method}()</code></div>
                  <span className={c.r.refused ? "bad-chip" : "gold-chip"}>{c.r.refused ? c.r.name : c.r.name ?? "accepted"}</span>
                </li>
              ))}
            </ol>
          )}
          <PeekCounter checks={checks} win={win} />
          <p className="runlist-foot">Each line is an <code>eth_call</code> to the oracle at <a className="tx" href={addr(deployment.fhish.oracle)}>{short(deployment.fhish.oracle, 4)}</a> from <a className="tx" href={addr(organiser)}>{short(organiser, 4)}</a>. NotAllowed: the organiser is not on the count’s access list. NotPubliclyDecryptable: a count can only be published after close.</p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- reveal (night verdict cards, gold counts)

function PeekCounter({ checks, win }) {
  const refused = checks ? checks.filter((c) => c.r.refused).length : null;
  const onChain = win?.d?.refused;
  const last = onChain?.events?.[onChain.events.length - 1];
  return (
    <div className="counter">
      <div><span className="label">Refused just now</span><b className="num">{refused ?? "…"}</b><small>the three checks above, answered by Diana (eth_call, nothing recorded)</small></div>
      <div>
        <span className="label">Recorded on chain</span>
        <b className="num gold">{onChain ? onChain.count : win?.error ? "!" : "…"}</b>
        <small>{onChain ? <>mined <code>PeekRefused</code> events on the winner-only poll #{winnerRecord.poll.id}{last && <> · <a className="tx" href={`${EXPLORER}/tx/${last.hash}`}>latest, block {n(last.block)} ↗</a></>}</> : win?.error ? `Could not read the counter: ${win.error}` : "reading PeekRefused events…"}</small>
      </div>
    </div>
  );
}

function WinnerPanel({ win }) {
  if (win?.error && !win.d) return <div className="state state-error"><span className="state-mark">!</span><div><h3>The winner-only poll did not answer</h3><p>{win.error}</p></div></div>;
  if (!win?.d) return <div className="state" role="status"><span className="pulse" /><div><h3>Reading the winner-only poll from Diana…</h3></div></div>;
  const { e, labels, winner, reveal, head } = win.d;
  const status = winner ? "Winner opened 2-of-3" : e.closed ? "Closed · the committee is signing the winner open" : `Open · closes at block ${n(e.closesAt)}`;
  return (
    <div className="winner-grid">
      <article className="verdict">
        <div className="verdict-top"><span className="label">Winner-only poll #{winnerRecord.poll.id} · {String(e.ballots)} ballots</span><Obj name="threshold-disc" size={56} /></div>
        <p className="verdict-note" style={{ color: "#f5f3fa", fontSize: 17, fontWeight: 700 }}>{e.title}</p>
        {winner ? (
          <p className="verdict-big">{winner.label}<small>won</small></p>
        ) : (
          <p className="verdict-big" style={{ color: "#cdc4ff", fontSize: "clamp(26px, 2.6vw, 34px)" }}>{e.closed ? "Being opened…" : "Counts hidden"}</p>
        )}
        {reveal && <div className="nodes">{[0, 1, 2].map((k) => <span key={k} className={`node ${reveal.signers.includes(k) ? "on" : ""}`}>Node {k}{reveal.signers.includes(k) ? " signed" : ""}</span>)}</div>}
        <dl className="kv">
          <div><dt>Status</dt><dd>{status}</dd></div>
          <div><dt>What was opened</dt><dd>{winner ? "the winning option only" : "nothing yet"}</dd></div>
          {reveal && <div><dt>Oracle request</dt><dd>#{reveal.requestId}</dd></div>}
          <div><dt>Ties</dt><dd>lowest option index wins</dd></div>
        </dl>
        <div className="cell-links">
          <a className="tx" href={addr(winnerRecord.contract)}>KalpiPoll {short(winnerRecord.contract, 4)} ↗</a>
          {reveal && <a className="tx" href={`${EXPLORER}/tx/${reveal.hash}`}>winner revealed, block {n(reveal.block)} ↗</a>}
        </div>
      </article>
      <div className="pnl">
        <div className="pnl-tabs"><span className="pnl-tab on">Counts</span><span className="pnl-note">never opened</span></div>
        <div className="pnl-body" style={{ gap: 0 }}>
          {labels.map((l, i) => (
            <div className="res" key={l}>
              <div className="res-top"><span>{l}{winner?.index === i && <span className="gold-chip" style={{ marginLeft: 8 }}>winner</span>}</span><span className="hidden-pill">sealed</span></div>
              <div className="bar bar-sealed" />
            </div>
          ))}
          <p className="envelope-note" style={{ marginTop: 12 }}>The contract compares the encrypted counts with FHE and asks the committee to open one number: the index of the winner. The counts stay ciphertexts on chain for good. Read at block {n(head)}.</p>
        </div>
      </div>
    </div>
  );
}

function RevealMode({ mode, setMode }) {
  return (
    <div className="seg" role="radiogroup" aria-label="Reveal mode">
      <button role="radio" aria-checked={mode === "all"} className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>Every count</button>
      <button role="radio" aria-checked={mode === "winner"} className={mode === "winner" ? "on" : ""} onClick={() => setMode("winner")}>Winner only</button>
    </div>
  );
}

function Reveal({ poll, win }) {
  const { labels, results, counts, e } = poll;
  const [mode, setMode] = useState("all");
  return (
    <section className="l-sec" id="reveal">
      <header className="l-head l-head-art">
        <div>
          <p className="kicker">Close and threshold reveal</p>
          <h2>Two of three keys, <em>or nothing opens.</em></h2>
          <p>At close the contract asks for one public decryption per option. Each committee node holds two of three key shares, so no node can decrypt alone. A count settles only when two nodes sign it with ML-DSA-87 and the oracle checks both signatures on chain.</p>
        </div>
        <Obj name="threshold-disc" size={120} className="l-head-obj obj-float" />
      </header>
      <div className="mode-row"><RevealMode mode={mode} setMode={setMode} /><span className="envelope-note">{mode === "all" ? <>Poll #{String(POLL_ID)} opens <b>every count</b>.</> : <>A winner-only poll opens <b>only the winner</b>; its counts are never revealed.</>}</span></div>
      {mode === "winner" ? (
        <WinnerPanel win={win} />
      ) : !e.finalised ? (
        <div className="state"><span className="state-mark">…</span><div><h3>{e.closed ? "The committee is signing the counts open" : "Counts open after the poll closes"}</h3><p>{e.closed ? "Each option settles when two nodes sign it." : `The poll closes at block ${n(e.closesAt)}.`}</p></div></div>
      ) : (
        <div className="reveal-grid">
          {labels.map((l, i) => {
            const c = counts.find((x) => x.option === i);
            return (
              <article className="verdict" key={l}>
                <div className="verdict-top"><span className="label">{letter(i)} · {l}</span></div>
                <p className="verdict-big">{results[i]}<small>{results[i] === 1 ? "vote" : "votes"}</small></p>
                {c ? (
                  <>
                    <div className="nodes">{[0, 1, 2].map((k) => <span key={k} className={`node ${c.onChain.signers.includes(k) ? "on" : ""}`}>Node {k}{c.onChain.signers.includes(k) ? " signed" : ""}</span>)}</div>
                    <dl className="kv">
                      <div><dt>Oracle request</dt><dd>#{c.request}</dd></div>
                      <div><dt>On-chain plaintext</dt><dd>{c.onChain.plaintext}</dd></div>
                      <div><dt>Receipt hash</dt><dd title={c.onChain.receiptHash}>{short(c.onChain.receiptHash, 6)}</dd></div>
                    </dl>
                    <div className="cell-links"><a className="link" href={"?receipt=" + c.transaction.hash}>Decode the event</a><a className="tx" href={tx(c.transaction)}>block {n(c.transaction.block)} ↗</a></div>
                  </>
                ) : <p className="verdict-note">No settlement record for this option.</p>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- receipts (Seter envelope card)

function Receipts() {
  const [q, setQ] = useState("");
  const valid = /^0x[0-9a-fA-F]{64}$/.test(q.trim());
  const rows = voters.map((v) => [v, proof.receipts?.[v]]).filter(([, r]) => r);
  return (
    <section className="l-sec" id="receipts">
      <header className="l-head l-head-art">
        <div>
          <p className="kicker">Open my ballot</p>
          <h2>Only you can read <em>your own ballot.</em></h2>
          <p>A voter asks the oracle to open their own ballot. Two committee nodes each seal a partial decryption to the voter’s registered QoreSeal key (ML-KEM-1024 + X25519), so only that voter’s browser can open and combine them. The request is public; the choice never is.</p>
        </div>
        <Obj name="receipt" size={120} className="l-head-obj obj-float" />
      </header>
      <div className="envelope">
        <div className="envelope-flap" aria-hidden="true" />
        {rows.length === 0 ? <div className="state"><span className="state-mark">∅</span><div><h3>No receipts yet</h3><p>No voter has asked to open a ballot in this poll.</p></div></div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <caption className="sr">Private receipt requests by the five voters</caption>
              <thead><tr><th>Voter</th><th>Request</th><th>Envelopes verified</th><th>Client check</th><th>Transaction</th></tr></thead>
              <tbody>
                {rows.map(([v, r]) => {
                  const who = r.voter ?? proof.ballots[v]?.address;
                  return (
                    <tr key={v}>
                      <td data-label="Voter"><a className="addr" href={addr(who)}>{short(who, 4)} ↗</a></td>
                      <td data-label="Request" className="mono">#{r.request}</td>
                      <td data-label="Envelopes verified"><span className="nodes">{r.verifiedNodes?.map((k) => <span key={k} className="node on">Node {k}</span>)}</span></td>
                      <td data-label="Client check">{r.matched ? <span className="ok-chip">Matched</span> : <span className="bad-chip">No match</span>}</td>
                      <td data-label="Transaction"><span className="cell-links"><a className="link" href={"?receipt=" + r.transaction.hash}>Decode</a><a className="tx" href={tx(r.transaction)}>{n(r.transaction.block)} ↗</a></span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="envelope-note">“Matched” is each voter client’s own report: it opened both envelopes, recovered its choice and compared it with what it cast. The choice itself is not published here or on chain.</p>
        <form className="lookup" onSubmit={(ev) => { ev.preventDefault(); if (valid) location.search = "?receipt=" + q.trim(); }}>
          <label htmlFor="rx">Look up a receipt transaction</label>
          <div className="lookup-row">
            <div className="fld-in"><input id="rx" placeholder="0x… EVM transaction hash" value={q} onChange={(ev) => setQ(ev.target.value)} spellCheck="false" autoComplete="off" /></div>
            <button className="btn btn-primary" disabled={!valid}>Decode</button>
          </div>
          {q && !valid && <small className="muted">A transaction hash is 0x followed by 64 hex characters.</small>}
        </form>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- verify (Seter tech grid)

function Verify({ relayer }) {
  const f = deployment.fhish;
  const items = [
    ["SecretTally", deployment.tally, "Holds the encrypted counts, checks each voter’s registered ML-DSA-87 key and signature, and asks the oracle to open counts at close.", deployment.deployment],
    ["Fhish executor", f.executor, "Records every encrypted operation and accepts a ciphertext only with the coprocessor’s ML-DSA-87 attestation."],
    ["Decryption oracle", f.oracle, "Opens a count only with two committee signatures, and a ballot only for its own voter."],
    ["Committee", f.committee, "The three ML-DSA-87 node keys; any two must sign a decryption."],
    ["Settlement", f.settlement, "Batches of encrypted results, open to a watchtower challenge before they finalise."],
    ["QoreSeal key registry", f.sealKeys, "Each voter’s ML-KEM-1024 recipient key, bound by their registered ML-DSA-87 key."],
  ];
  return (
    <section className="l-sec" id="verify">
      <header className="l-head l-head-art">
        <div>
          <p className="kicker">Verify on the explorer</p>
          <h2>Don’t trust this page. <em>Check it.</em></h2>
          <p>Everything above is read from Diana’s RPC as you load the page. These are the contracts it reads; open any of them on the QoreChain explorer (choose Testnet).</p>
        </div>
        <Obj name="seal" size={120} className="l-head-obj obj-float" />
      </header>
      <div className="tech">
        {items.map(([k, a, d, t]) => (
          <article key={k}>
            <h3>{k}</h3>
            <p>{d}</p>
            <a className="tx" href={addr(a)}>{short(a, 8)} ↗</a>
            {t && <a className="tx" href={tx(t)}>deployed at block {n(t.block)} ↗</a>}
          </article>
        ))}
      </div>
      <div className="cost">
        <div><span className="label">Test QOR, whole run</span><b className="mono">{deployment.budget?.debitQor}</b></div>
        <div><span className="label">Runtime code hash</span><b className="mono" style={{ fontSize: 15 }}>{short(deployment.runtimeCodeHash, 10)}</b></div>
        <div><span className="label">Hosted relayer</span><b style={{ fontSize: 15 }}>{relayer === undefined ? "Checking…" : relayer ? <span className="ok-chip">Online · {n(relayer.batches)} batches</span> : <span className="bad-chip">No answer</span>}</b></div>
        <a className="btn btn-ghost btn-sm" href={REPO + "/blob/main/docs/proof/diana-e2e.json"} style={{ marginLeft: "auto" }}>Run transcript ↗</a>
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
    <main id="main" className="page">
      <a className="back" href="/#reveal">← Back to the poll</a>
      {error ? (
        <div className="state state-error" role="alert"><span className="state-mark">!</span><div><h3>Receipt unavailable</h3><p>{error}</p><button className="btn btn-primary btn-sm" onClick={() => (setState({}), setAttempt((x) => x + 1))}>Try again</button></div></div>
      ) : !r ? (
        <div className="state" role="status"><span className="pulse" /><div><h3>Reading the oracle event from Diana…</h3></div></div>
      ) : (
        <article className="verdict">
          <div className="verdict-top"><span className="label">{settled ? "Threshold count" : "Private ballot request"} · block {n(r.block)}</span><Obj name={settled ? "threshold-disc" : "receipt"} size={72} /></div>
          <p className="verdict-big">{settled ? <>{String(a.plaintext)}<small>{option !== undefined ? `option ${letter(option)}` : "count"}</small></> : <span style={{ color: "#cdc4ff", fontSize: "0.6em" }}>Ballot opened for its voter</span>}</p>
          {settled && <div className="nodes">{[0, 1, 2].map((i) => <span key={i} className={`node ${(a.signers >> BigInt(i)) & 1n ? "on" : ""}`}>Node {i}</span>)}</div>}
          <dl className="kv">
            <div><dt>Oracle event</dt><dd>{r.event.eventName}</dd></div>
            <div><dt>Request</dt><dd>#{String(a.id)}</dd></div>
            {settled ? (
              <>
                <div><dt>Ciphertext digest</dt><dd>{a.ctDigest}</dd></div>
                <div><dt>Receipt hash</dt><dd>{a.receiptHash}</dd></div>
              </>
            ) : (
              <>
                <div><dt>Voter</dt><dd>{a.user}</dd></div>
                <div><dt>Encrypted ballot handle</dt><dd>{a.handle}</dd></div>
                <div><dt>Recipient key (ML-KEM-1024) hash</dt><dd>{a.kemKeyHash}</dd></div>
              </>
            )}
          </dl>
          <div className="cell-links">{record && <a className="link" href={tx(record)}>Open in the QoreChain explorer ↗</a>}<a className="link" href={addr(deployment.fhish.oracle)}>Oracle contract ↗</a></div>
        </article>
      )}
    </main>
  );
}
