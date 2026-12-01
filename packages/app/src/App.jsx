import { useCallback, useEffect, useMemo, useState } from "react";
import { hexToBytes, keccak256, toHex } from "viem";
import { mldsa87 } from "@qorechain/pqc";
import {
  A,
  DEV_ACCOUNTS,
  NETWORK,
  attestInput,
  dep,
  encryptInBrowser,
  ensureSealKey,
  pqKeys,
  pub,
  revealInBrowser,
  short,
  walletFor,
} from "@fhish/dashboard/src/lib/fhish.js";
import { createdId, deployment, read, send, signerReceipts, snapshot } from "./polls.js";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const format = (n) => n.toLocaleString("en");
const pad = (n) => String(n).padStart(2, "0");
const message = (err) => err.shortMessage ?? err.message;
const noBallot = /^0x0+$/;

function CreatePoll({ wallet, onCreate, onCancel, busy, setBusy }) {
  const [error, setError] = useState("");
  async function submit(ev) {
    ev.preventDefault();
    const data = new FormData(ev.currentTarget);
    const title = data.get("title").trim();
    const labels = data
      .get("labels")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!title || labels.length < 2 || labels.length > 8 || new Set(labels).size !== labels.length)
      return setError("Enter a question and two to eight distinct options, one per line.");
    setBusy(true);
    setError("");
    try {
      const rc = await send(wallet, "createElection", [title, labels, BigInt(data.get("blocks"))]);
      onCreate(createdId(rc));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="create-layout">
      <section className="sheet form-sheet">
        <div className="sheet-head">
          <h1>Create a poll</h1>
          <p>Write the question voters will see on their ballots.</p>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <label>
              Poll question
              <input name="title" required maxLength="180" autoFocus />
            </label>
            <label>
              Ballot options <small>One per line · 2–8 options</small>
              <textarea name="labels" rows="4" required />
            </label>
            <label>
              Voting window <small>Number of devchain blocks</small>
              <input name="blocks" type="number" min="1" max="100000" defaultValue="120" required />
            </label>
            <div className="controls">
              <button className="primary">{busy ? "Creating poll…" : "Create poll"}</button>
              <button type="button" className="secondary" onClick={onCancel}>
                Cancel
              </button>
            </div>
          </fieldset>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      </section>
      <img className="create-art" src="/art/create.webp" alt="" />
    </main>
  );
}

function ReceiptList({ id, labels }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    signerReceipts(id)
      .then((value) => {
        if (value.length !== labels.length) throw new Error("Waiting for all settlement receipts.");
        if (current) setRows(value.sort((a, b) => a.option - b.option));
      })
      .catch((err) => {
        if (current) setError(message(err));
      });
    return () => {
      current = false;
    };
  }, [id, labels.length, attempt]);
  return (
    <section className="receipts">
      <h3>Signer receipts</h3>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              retry(attempt + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : !rows ? (
        <p role="status">Reading oracle receipts…</p>
      ) : (
        rows.map((r) => (
          <details key={r.requestId}>
            <summary>
              <span>{labels[r.option]}</span>
              <b>Nodes {r.signers.join(" + ")}</b>
            </summary>
            <dl>
              <dt>Request / block</dt>
              <dd>
                {String(r.requestId)} / {String(r.block)}
              </dd>
              <dt>Receipt hash</dt>
              <dd>{r.hash}</dd>
              <dt>Settlement transaction</dt>
              <dd>{r.tx}</dd>
            </dl>
          </details>
        ))
      )}
    </section>
  );
}

function Poll({ s, wallet, busy, setBusy, refresh }) {
  const [choice, setChoice] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [opened, setOpened] = useState(null);
  const { id, e, head, mine, health, labels, results } = s;
  const me = wallet.account.address;
  const voted = !noBallot.test(mine);
  const open = !e.closed && head < e.closesAt;
  const online = health.nodes.filter(Boolean).length;
  const ready = health.coprocessor && online >= 2;
  async function run(name, fn) {
    if (busy) return;
    setBusy(true);
    setAction(name);
    setError("");
    setLog([]);
    try {
      await fn((line) => setLog((lines) => [...lines, line]));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
      refresh();
    }
  }
  async function cast(step) {
    const { mldsa } = await ensureSealKey(wallet, step);
    step("Encrypting your choice in this browser with TFHE WASM…");
    const enc = await encryptInBrowser(5, BigInt(choice));
    step(
      `Browser encrypted ${format(enc.bytes)} bytes in ${enc.ms} ms. Requesting the relayer’s attestation.`,
    );
    const input = await attestInput({ ty: 5, list: enc.hex, user: me, app: deployment.tally });
    step("Signing the ballot with your registered ML-DSA-87 key…");
    const digest = await read("ballotDigest", [id, input.handle, me]);
    const sig = toHex(mldsa87.sign(mldsa.secretKey, hexToBytes(digest)));
    const rc = await send(wallet, "vote", [id, input.handle, input.proof, toHex(mldsa.publicKey), sig]);
    setChoice(null);
    step(`Ballot counted into encrypted totals in block ${rc.blockNumber}.`);
  }
  async function close(step) {
    if (!e.closed) {
      await send(wallet, "close", [id]);
      step("Poll closed. The oracle requested decryption of each count.");
    }
    step("Waiting for settlement and two committee signatures per option…");
    for (let i = 0; i < 120; i++) {
      if ((await read("election", [id])).finalised) return step("Final counts recorded on chain.");
      if (i % 4 === 3) await pub.request({ method: "qore_devMine", params: ["0x6"] });
      await pause(1000);
    }
    throw new Error("Settlement is still pending. Check the relayer and resume the reveal.");
  }
  const activity = (location) =>
    action === location &&
    (log.length > 0 || error) && (
      <div className="activity" role="status">
        <h3>
          {location === "vote"
            ? "Encryption record"
            : location === "unseal"
              ? "Private decryption record"
              : "Chain record"}
        </h3>
        <ol>
          {log.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
        {error && <p className="error">{error}</p>}
      </div>
    );
  return (
    <main className="desk">
      <section className="sheet ballot">
        <div className="paper-meta">
          <span>
            Ballot paper <b>/ {pad(id)}</b>
          </span>
          <span>{open ? "Voting open" : "Voting ended"}</span>
        </div>
        <h1>{e.title}</h1>
        <fieldset className="choices" disabled={busy || !open || voted}>
          <legend>{voted ? "Your ballot is sealed" : open ? "Mark one choice" : "Ballot options"}</legend>
          {labels.map((l, i) => (
            <label className={"option" + (choice === i ? " selected" : "")} key={i}>
              <input type="radio" name="choice" checked={choice === i} onChange={() => setChoice(i)} />
              <span>{l}</span>
              <small>{String.fromCharCode(65 + i)}</small>
            </label>
          ))}
        </fieldset>
        {open && !voted && (
          <div className="cast-row">
            <button
              className="primary"
              disabled={busy || choice == null || !ready}
              onClick={() => run("vote", cast)}
            >
              {busy && action === "vote" ? "Sealing ballot…" : "Seal & cast ballot"}{" "}
              <span aria-hidden="true">↗</span>
            </button>
            <p>
              Encrypted in this browser.{" "}
              <br />
              One ballot per registered key.
            </p>
          </div>
        )}
        {activity("vote")}
        {voted && (
          <section className="personal">
            <div className="personal-row">
              <div>
                <h3>Your private receipt</h3>
                <code>{short(mine, 8)}</code>
              </div>
              <button
                className="secondary"
                disabled={busy || !ready}
                onClick={() =>
                  run("unseal", async (step) => {
                    const registered = await pub.readContract({
                      address: dep.sealKeys,
                      abi: A.SealKeyRegistry,
                      functionName: "kemKeyHash",
                      args: [me],
                    });
                    if (registered !== keccak256(toHex(pqKeys(me).seal.mlkemPublicKey)))
                      throw new Error(
                        "This browser does not hold the registered recipient key. Return to the profile that cast this ballot.",
                      );
                    const r = await revealInBrowser(wallet, mine, step);
                    setOpened(Number(r.value));
                    step(`Opened in this tab with signatures from nodes ${r.nodes.join(" and ")}.`);
                  })
                }
              >
                {busy && action === "unseal" ? "Unsealing…" : "Unseal my ballot"}
              </button>
            </div>
            {opened != null && (
              <p className="opened">
                You voted for <strong>{labels[opened] ?? "a blank ballot"}</strong>.
              </p>
            )}
            {activity("unseal")}
          </section>
        )}
      </section>
      <aside className="register" aria-label="Live tally">
        <div className="register-title">
          <span className="status-dot" /> Live poll register
        </div>
        <div className="sealed-stage">
          <img className="register-art" src={e.finalised ? "/art/opened.webp" : "/art/sealed.webp"} alt="" />
          <div className="stage-caption">
            <span>Poll {pad(id)}</span>
            <span>{e.finalised ? "Revealed" : "Sealed"}</span>
          </div>
        </div>
        <div className="register-body">
          <h2>{e.finalised ? "Final result" : e.closed ? "Reveal in progress" : "Counts hidden"}</h2>
          <p className="turnout">
            {format(e.ballots)} {e.ballots === 1n ? "ballot" : "ballots"} cast
            {!e.finalised && ", counts hidden"}.
          </p>
          {e.finalised ? (
            <>
              <div className="totals">
                {labels.map((l, i) => (
                  <div key={i}>
                    <span>{l}</span>
                    <b>{String(results[i])}</b>
                  </div>
                ))}
              </div>
              <ReceiptList id={id} labels={labels} />
            </>
          ) : (
            <p className="detail">
              Only turnout is public. At close, two of three committee members sign each count.
            </p>
          )}
          {!ready && (
            <p className="error" role="status">
              Relayer unavailable. Voting and unsealing need the coprocessor and two committee nodes.
            </p>
          )}
          {!e.closed && (
            <button
              className="peek"
              disabled={busy}
              onClick={() =>
                run("peek", async (step) => {
                  const [tally] = await read("tallies", [id]);
                  try {
                    await pub.simulateContract({
                      account: e.organiser,
                      address: dep.oracle,
                      abi: A.FhishDecryptionOracle,
                      functionName: "requestUserDecryption",
                      args: [tally],
                    });
                  } catch (err) {
                    if (err.cause?.data?.errorName !== "NotAllowed") throw err;
                    step("NotAllowed · the oracle refused the organiser’s request for a running count.");
                    return;
                  }
                  throw new Error("The oracle unexpectedly allowed the request.");
                })
              }
            >
              Try to peek as organiser <span aria-hidden="true">↗</span>
            </button>
          )}
          {activity("peek")}
        </div>
      </aside>
      <section className="chain">
        <div>
          <h3>Poll administration</h3>
          <p>
            Current block <b>{String(head)}</b> · Closing block <b>{String(e.closesAt)}</b>
          </p>
        </div>
        {!e.finalised && (
          <button
            className="secondary"
            disabled={busy || (!open && !ready)}
            onClick={() =>
              open
                ? run("close", async (step) => {
                    const remaining = e.closesAt - (await pub.getBlockNumber());
                    if (remaining > 0n)
                      await pub.request({ method: "qore_devMine", params: [toHex(remaining)] });
                    step("Voting window ended on the local devchain.");
                  })
                : run("close", close)
            }
          >
            {open
              ? "Advance to closing block"
              : busy && action === "close"
                ? "Revealing…"
                : e.closed
                  ? "Resume reveal"
                  : "Close & reveal"}
          </button>
        )}
        {activity("close")}
      </section>
    </main>
  );
}

export default function App() {
  const [who, setWho] = useState(DEV_ACCOUNTS[0]?.name);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tick, update] = useState(0);
  const refresh = useCallback(() => update((n) => n + 1), []);
  const wallet = useMemo(() => {
    const a = DEV_ACCOUNTS.find((x) => x.name === who);
    return a && walletFor(a.account);
  }, [who]);
  const scope = String(selected) + who;
  const current = data?.scope === scope ? data : null;
  useEffect(() => {
    if (!deployment || !wallet) return;
    let alive = true,
      timer;
    async function load() {
      try {
        const value = await snapshot(selected, wallet.account.address);
        if (alive) {
          setData({ ...value, scope });
          setError("");
        }
      } catch (err) {
        if (alive) setError(message(err));
      }
      if (alive) timer = setTimeout(load, 2500);
    }
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [wallet, selected, scope, tick]);
  const setup = !deployment || !wallet || NETWORK !== "local";
  const stamp = current?.health;
  return (
    <div className="wrap">
      <header className="mast">
        <div className="brand">
          <i className="brandmark" aria-hidden="true">
            Ⅲ
          </i>
          Secret Tally
        </div>
        <div className="mast-right">
          <span className="network">Local devchain</span>
          {wallet && (
            <label className="voter">
              Voter{" "}
              <select
                aria-label="Voter"
                value={who}
                disabled={busy}
                onChange={(ev) => setWho(ev.target.value)}
              >
                {DEV_ACCOUNTS.map((a) => (
                  <option key={a.name}>{a.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </header>
      <nav aria-label="Poll desk">
        <div className="nav-left">
          <strong>Poll desk</strong>
          {current?.count > 0n && (
            <>
              <span aria-hidden="true">/</span>
              <select
                aria-label="View poll"
                disabled={busy}
                value={String(current.id)}
                onChange={(ev) => {
                  setSelected(BigInt(ev.target.value));
                  setCreating(false);
                }}
              >
                {Array.from({ length: Number(current.count) }, (_, i) => (
                  <option key={i} value={i + 1}>
                    Poll {pad(i + 1)}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <div className="desk-tools">
          <a className="guide-link" href="/diana">Diana register</a>
          <a className="guide-link" href="/docs/how-it-works">Docs</a>
          {!setup && !creating && current?.count > 0n && (
            <button className="new" disabled={busy || !!error} onClick={() => setCreating(true)}>
              ＋ Create poll
            </button>
          )}
        </div>
      </nav>
      {setup ? (
        <main className="sheet blank">
          <h1>Setup required</h1>
          <p>
            Start the local Docker poll desk with <code>./scripts/local.sh app</code>.
          </p>
        </main>
      ) : error ? (
        <main className="sheet blank">
          <h1>Chain unavailable</h1>
          <p>Check the local devchain and relayer.</p>
          <p className="error">{error}</p>
          <button className="secondary" onClick={refresh}>
            Retry connection
          </button>
        </main>
      ) : creating ? (
        <CreatePoll
          wallet={wallet}
          busy={busy}
          setBusy={setBusy}
          onCancel={() => setCreating(false)}
          onCreate={(id) => {
            setSelected(id);
            setCreating(false);
            refresh();
          }}
        />
      ) : !current ? (
        <main className="sheet blank" role="status">
          <h1>Reading the poll desk…</h1>
        </main>
      ) : !current.id ? (
        <main className="sheet empty-desk">
          <div className="blank"><h1>No polls yet.</h1>
          <p>Create a poll to collect encrypted ballots and reveal the counts after voting closes.</p>
          <button className="primary" onClick={() => setCreating(true)}>
            Create poll
          </button></div>
          <img src="/art/desk.webp" alt="" />
        </main>
      ) : (
        <Poll
          key={current.id + ":" + who}
          s={current}
          wallet={wallet}
          busy={busy}
          setBusy={setBusy}
          refresh={refresh}
        />
      )}
      <footer>
        <span>
          Secret Tally <i>/</i> Fhish on QoreChain
        </span>
        <span>
          {stamp
            ? `${stamp.nodes.filter(Boolean).length}/3 committee nodes online`
            : "Committee status unavailable"}
        </span>
        {deployment && (
          <span>
            Contract <code>{short(deployment.tally)}</code>
          </span>
        )}
      </footer>
    </div>
  );
}
