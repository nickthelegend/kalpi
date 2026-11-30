import { useCallback, useEffect, useMemo, useState } from "react";
import { hexToBytes, toHex } from "viem";
import { mldsa87 } from "@qorechain/pqc";
import {
  A as FHISH, DEV_ACCOUNTS, NETWORK, attestInput, dep as fhishDep, encryptInBrowser, ensureSealKey, pub, relayerStatus,
  revealInBrowser, short, walletFor,
} from "@fhish/dashboard/src/lib/fhish.js";
import generated from "./generated/tally.json";

const T = generated.abi;
const D = generated.deployment;

function useAction() {
  const [steps, setSteps] = useState([]);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn) => {
    setBusy(true);
    setSteps([]);
    const step = (text) => setSteps((s) => [...s.map((x) => ({ ...x, state: "done" })), { text, state: "" }]);
    try {
      const out = await fn(step);
      setSteps((s) => s.map((x) => ({ ...x, state: "done" })));
      return out;
    } catch (e) {
      setSteps((s) => [...s.map((x) => ({ ...x, state: "done" })), { text: e.cause?.data?.errorName ? `refused on chain: ${e.cause.data.errorName}` : e.shortMessage ?? e.message, state: "fail" }]);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);
  return { steps, busy, run };
}

const Steps = ({ steps }) => steps.length ? <ul className="steps">{steps.map((s, i) => <li key={i} className={s.state}><span>{s.text}</span></li>)}</ul> : null;

async function send(wallet, fn, args) {
  const hash = await wallet.writeContract({ address: D.tally, abi: T, functionName: fn, args, gas: 12_000_000n });
  const rc = await pub.waitForTransactionReceipt({ hash });
  if (rc.status !== "success") throw new Error(`${fn} reverted`);
  return rc;
}

function useElection() {
  const [s, setS] = useState(null);
  const [health, setHealth] = useState(null);
  const load = useCallback(async () => {
    try {
      const id = await pub.readContract({ address: D.tally, abi: T, functionName: "electionCount" });
      if (id === 0n) return setS({ id: 0n });
      const [e, labels, results, head, h] = await Promise.all([
        pub.readContract({ address: D.tally, abi: T, functionName: "election", args: [id] }),
        pub.readContract({ address: D.tally, abi: T, functionName: "labels", args: [id] }),
        pub.readContract({ address: D.tally, abi: T, functionName: "results", args: [id] }),
        pub.getBlockNumber(),
        relayerStatus(),
      ]);
      setS({ id, e, labels, results, head });
      setHealth(h);
    } catch (err) {
      setS({ error: err.shortMessage ?? err.message });
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [load]);
  return { s, health, load };
}

export default function App() {
  const { s, health, load } = useElection();
  const [who, setWho] = useState(DEV_ACCOUNTS[0]?.name);
  const [pick, setPick] = useState(null);
  const [mine, setMine] = useState(null);
  const [opened, setOpened] = useState(null);
  const vote = useAction();
  const peek = useAction();
  const closeA = useAction();
  const unseal = useAction();
  const wallet = useMemo(() => {
    const a = DEV_ACCOUNTS.find((x) => x.name === who);
    return a ? walletFor(a.account) : null;
  }, [who]);
  const me = wallet?.account.address;

  useEffect(() => {
    setOpened(null);
    if (!s?.id || !me) return;
    pub.readContract({ address: D.tally, abi: T, functionName: "ballotOf", args: [s.id, me] }).then(setMine).catch(() => setMine(null));
  }, [s?.id, me, s?.e?.ballots]);

  if (!D) return <div className="wrap"><div className="setup"><b>Setup required.</b> No Secret Tally deployment found. Run <span className="mono">node packages/node/src/serve.mjs</span>, then <span className="mono">pnpm --filter @secret-tally/app build</span>.</div></div>;
  const online = health?.coprocessor && health.nodes.filter(Boolean).length >= 2;
  const e = s?.e;
  const open = e && !e.closed && s.head < e.closesAt;
  const hasVoted = mine && !/^0x0+$/.test(mine);
  const total = e?.finalised ? s.results.reduce((a, b) => a + Number(b), 0) : 0;

  return (
    <div className="wrap">
      <header className="top">
        <div className="mark"><h1>Secret Tally</h1><span>on Fhish · QoreChain</span></div>
        <span className="pill"><span className={`dot ${!health ? "" : online ? "on" : "off"}`} />{!health ? "checking relayer…" : online ? `committee ${health.nodes.filter(Boolean).length}/3 online` : "relayer offline"}</span>
        <select value={who} onChange={(ev) => setWho(ev.target.value)} aria-label="voter">
          {DEV_ACCOUNTS.map((a) => <option key={a.name} value={a.name}>{a.name} · {short(a.account.address)}</option>)}
        </select>
      </header>

      <section className="lede">
        <div className="eyebrow">Election #{s?.id?.toString() ?? "…"} · {NETWORK === "local" ? "local devchain" : "qorechain-diana"}</div>
        <h2>{e ? e.title : "…"} <i>Nobody can see the count until it closes.</i></h2>
        <p>Your ballot is encrypted in this tab and signed with your post-quantum key. The contract adds it to counts that no one, organiser included, can open. At close, two of three independent nodes decrypt the totals; your own ballot stays readable by you alone.</p>
      </section>
      {s?.error && <div className="setup"><b>Can't read the chain.</b> {s.error}</div>}

      <div className="grid">
        <div className="card">
          <div className="eyebrow">Your ballot</div>
          <h3>{hasVoted ? "Cast and sealed" : open ? "Mark one choice" : "Voting has ended"}</h3>
          <p className="sub">{open ? `Closes at block ${e.closesAt} (now ${s.head}).` : e ? `Closed at block ${e.closesAt}.` : ""} One ballot per ML-DSA-87 key.</p>
          <div className="options" role="radiogroup">
            {(s?.labels ?? []).map((l, i) => (
              <button key={l} className="opt" role="radio" aria-checked={pick === i} disabled={!open || hasVoted} onClick={() => setPick(i)}>
                <span className="box" /><span>{l}</span>
              </button>
            ))}
          </div>
          {open && !hasVoted && (
            <button className="btn seal" disabled={vote.busy || pick == null || !online} onClick={() => vote.run(async (step) => {
              const { mldsa } = await ensureSealKey(wallet, step);
              step("encrypt your choice in this tab (tfhe WASM, the network's public key)");
              const enc = await encryptInBrowser(5, BigInt(pick));
              step(`ballot ciphertext: ${enc.bytes.toLocaleString()} bytes in ${enc.ms} ms; Fhish's relayer attests it with ML-DSA-87`);
              const inp = await attestInput({ ty: 5, list: enc.hex, user: me, app: D.tally });
              step("sign the ballot with your ML-DSA-87 key (the chain checks it with pqcVerify and pqcKeyStatus)");
              const digest = await pub.readContract({ address: D.tally, abi: T, functionName: "ballotDigest", args: [s.id, inp.handle, me] });
              const sig = toHex(mldsa87.sign(mldsa.secretKey, hexToBytes(digest)));
              const rc = await send(wallet, "vote", [s.id, inp.handle, inp.proof, toHex(mldsa.publicKey), sig]);
              step(`counted into sealed tallies · block ${rc.blockNumber} · ${rc.gasUsed.toLocaleString()} gas`);
              load();
            })}>{vote.busy ? "Sealing…" : "Seal & cast ballot"}</button>
          )}
          <Steps steps={vote.steps} />
          {hasVoted && (
            <div className="receipt">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div><div className="eyebrow">Your receipt</div><span className="mono">{short(mine, 8)}</span></div>
                <button className="btn ghost" disabled={unseal.busy} onClick={() => unseal.run(async (step) => {
                  const r = await revealInBrowser(wallet, mine, step);
                  setOpened(Number(r.value));
                  step("only you could open this: the nodes sealed it to your ML-KEM-1024 key");
                })}>{unseal.busy ? "Unsealing…" : "Unseal my ballot"}</button>
              </div>
              {opened != null && <div style={{ marginTop: 10 }}>You voted for <b>{s.labels[opened] ?? `option ${opened} (blank)`}</b> <span className="stamp ok">yours only</span></div>}
              <Steps steps={unseal.steps} />
            </div>
          )}
        </div>

        <div className="card">
          <div className="eyebrow">The count</div>
          <h3>{e?.finalised ? "Final result" : e?.closed ? "Counting…" : "Sealed until close"}</h3>
          <p className="sub">{e ? `${e.ballots} ballot${e.ballots === 1n ? "" : "s"} cast.` : ""} {e?.finalised ? "Each count was decrypted by 2 of 3 nodes and their ML-DSA-87 signatures checked on chain." : "Counts are ciphertexts only this contract may use; there is no key to read them early."}</p>
          <div className="count">
            {(s?.labels ?? []).map((l, i) => (
              <div className="bar" key={l}>
                <div className="label"><span>{l}</span>{e?.finalised ? <b>{s.results[i].toString()}</b> : <span className="stamp">sealed</span>}</div>
                <div className="track">{e?.finalised ? <div className="fill" style={{ width: `${total ? (Number(s.results[i]) / total) * 100 : 0}%` }} /> : <div className="sealed" />}</div>
              </div>
            ))}
          </div>
          {!e?.finalised && (
            <div className="row" style={{ marginTop: 18 }}>
              <button className="btn ghost" disabled={peek.busy} onClick={() => peek.run(async (step) => {
                const tallies = await pub.readContract({ address: D.tally, abi: T, functionName: "tallies", args: [s.id] });
                step(`ask Fhish to decrypt the running count for "${s.labels[0]}" as ${who}`);
                await pub.simulateContract({ account: wallet.account, address: fhishDep.oracle, abi: FHISH.FhishDecryptionOracle, functionName: "requestUserDecryption", args: [tallies[0]] });
                throw new Error("unexpected: allowed");
              })}>Try to peek</button>
              {open && NETWORK === "local" && (
                <button className="btn ghost" onClick={async () => { await pub.request({ method: "qore_devMine", params: [toHex(Number(e.closesAt) - Number(s.head))] }); load(); }}>
                  Skip to close (local devchain)
                </button>
              )}
              {!open && !e?.closed && e && (
                <button className="btn" disabled={closeA.busy} onClick={() => closeA.run(async (step) => {
                  step("close voting: the contract asks the committee to decrypt each count");
                  await send(wallet, "close", [s.id]);
                  step("waiting for settlement finality and 2-of-3 signed decryptions");
                  for (let i = 0; i < 200; i++) {
                    const el = await pub.readContract({ address: D.tally, abi: T, functionName: "election", args: [s.id] });
                    if (el.finalised) return step("result written on chain");
                    if (NETWORK === "local" && i % 4 === 3) await pub.request({ method: "qore_devMine", params: ["0x6"] });
                    await new Promise((r) => setTimeout(r, 1500));
                  }
                  throw new Error("not finalised yet: is the relayer running?");
                })}>Close & count</button>
              )}
            </div>
          )}
          <Steps steps={[...peek.steps, ...closeA.steps]} />
        </div>
      </div>

      <div className="how">
        <div><b>Sealed in your tab</b><span>TFHE ciphertext of your choice, under the network key.</span></div>
        <div><b>Signed once</b><span>Your registered ML-DSA-87 key signs it; that key can't vote again.</span></div>
        <div><b>Counted blind</b><span>eq, select, add on ciphertexts: the count is never in the clear.</span></div>
        <div><b>Opened by 2 of 3</b><span>At close only. Your ballot: by you, through ML-KEM-1024.</span></div>
      </div>
      <footer className="foot">
        <span>Secret Tally · MIT · runs on Fhish (credited) · Zama tfhe-rs</span>
        <span>Contract <span className="mono">{short(D.tally)}</span></span>
        {NETWORK === "local" && <span>Local accounts use the public test mnemonic; your post-quantum keys live in this browser.</span>}
      </footer>
    </div>
  );
}
