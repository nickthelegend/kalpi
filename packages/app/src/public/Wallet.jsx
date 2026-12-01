// "Vote with your own QoreX wallet": the judges' poll on Kalpi v2. Connects QoreX with the official
// @qorechain/qorex-rainbowkit connector, reads the account's registered ML-DSA-87 key with the pqcKeyStatus precompile,
// encrypts the choice in this tab, has QoreX sign the ballot (signArbitrary, QoreSign message format), checks that
// signature here against the registered key, and hands it to the relayer, which submits SecretTally.voteSigned.
import { useEffect, useMemo, useState } from "react";
import { WagmiProvider, createConfig, http, useAccount } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConnectButton, RainbowKitProvider, connectorsForWallets, lightTheme } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { qorechainTestnet, qorexWallet } from "@qorechain/qorex-rainbowkit";
import { QOREX_DOWNLOAD_URLS, QORECHAIN_TESTNET_CHAIN_ID, getQorexNative, hasCapability, isQorexInstalled } from "@qorechain/qorex-types";
import { messagePqSignBytes } from "@qorechain/qoresign";
import { mldsa87 } from "@qorechain/pqc";
import { getAddress, hexToBytes, toHex } from "viem";
import { RPC, V2_POLL, addr, attestBallot, hasVoted, loadV2, n, pqcKeyStatus, sealChoice, short, v2, v2Digest } from "./diana.js";

const config = createConfig({
  chains: [qorechainTestnet],
  connectors: connectorsForWallets([{ groupName: "QoreChain", wallets: [() => qorexWallet({ pollAccountsOnFocus: true })] }], { appName: "Kalpi", projectId: "kalpi" }),
  transports: { [qorechainTestnet.id]: http(RPC) },
});
const queryClient = new QueryClient();
const letter = (i) => String.fromCharCode(65 + i);
const Arr = () => <span className="arr" aria-hidden="true">→</span>;

export default function Wallet() {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={lightTheme({ accentColor: "#16131e", borderRadius: "large", fontStack: "system" })} modalSize="compact">
          <Judges />
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

/** QoreX returns a QoreSign MessageSignature ({ pq: { signature: base64 } }); accept the ML-DSA-87 part in any encoding. */
function pqSignatureFrom(res) {
  const seen = [];
  const walk = (o) => {
    if (o == null) return;
    if (typeof o === "string" || o instanceof Uint8Array) seen.push(o);
    else if (Array.isArray(o) && o.length > 1000 && o.every((x) => typeof x === "number")) seen.push(Uint8Array.from(o));
    else if (typeof o === "object") Object.values(o).forEach(walk);
  };
  if (res?.pq?.signature) seen.push(res.pq.signature);
  walk(res);
  for (const c of seen) {
    let b = null;
    try {
      if (c instanceof Uint8Array) b = c;
      else if (/^0x[0-9a-f]+$/i.test(c)) b = hexToBytes(c);
      else if (/^[A-Za-z0-9+/=]+$/.test(c)) b = Uint8Array.from(atob(c), (ch) => ch.charCodeAt(0));
    } catch { b = null; }
    if (b?.length === 4627) return b;
  }
  return null;
}

const STEPS = [
  ["key", "Your registered ML-DSA-87 key", "read from the pqcKeyStatus precompile"],
  ["seal", "Encrypt and prove your choice in this tab", "TFHE with a zero-knowledge input proof, attested to the relayer"],
  ["sign", "Sign the ballot in QoreX", "signArbitrary, checked here against your registered key"],
  ["relay", "Relayed to voteSigned", "Diana checks pqcKeyStatus and pqcVerify again, then counts it"],
];

function Judges() {
  const { address, isConnected } = useAccount();
  const [poll, setPoll] = useState(null);
  const [relay, setRelay] = useState(undefined);
  const [choice, setChoice] = useState(null);
  const [run, setRun] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const installed = useMemo(() => (typeof window !== "undefined" ? isQorexInstalled() : false), []);

  useEffect(() => {
    let live = true;
    const load = () => loadV2().then((p) => live && setPoll(p), () => {});
    load();
    fetch("/api/relay").then(async (r) => live && setRelay(r.ok ? await r.json() : { error: (await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}` }), (e) => live && setRelay({ error: e.message }));
    const t = setInterval(load, 15_000);
    return () => ((live = false), clearInterval(t));
  }, [run.relay]);

  async function vote() {
    setBusy(true); setError(""); setRun({});
    let step = "key";
    try {
      const q = getQorexNative();
      if (!q) throw new Error("QoreX is not available in this browser.");
      await q.enable(QORECHAIN_TESTNET_CHAIN_ID);
      const k = await q.getKey(QORECHAIN_TESTNET_CHAIN_ID);
      const voter = getAddress(toHex(Uint8Array.from(k.address)));
      const status = await pqcKeyStatus(voter);
      if (!status.registered || !status.proven || status.algorithm !== 1) throw new Error(`${k.bech32Address} has no registered, possession-proven ML-DSA-87 key on Diana. Register it in QoreX first (Settings → Security), then come back.`);
      if (await hasVoted(status.publicKey)) throw new Error("This ML-DSA-87 key has already voted in the judges’ poll. One ballot per key.");
      setRun((r) => ({ ...r, key: { voter, bech32: k.bech32Address, keyHash: status.keyHash } }));

      step = "seal";
      let rs = relay;
      if (!rs?.relayer) {
        const r = await fetch("/api/relay");
        rs = await r.json().catch(() => ({}));
        if (!r.ok || !rs.relayer) throw new Error(rs.error ?? `The relayer is not available right now (HTTP ${r.status}).`);
        setRelay(rs);
      }
      if (!rs.ready) throw new Error("The relayer is out of test QOR for gas right now.");
      const sealed = await sealChoice(choice, { user: rs.relayer, app: v2.tally });
      const att = await attestBallot(sealed, rs.relayer, v2.tally);
      if (!att.ok) throw new Error("The coprocessor’s attestation did not verify against the executor’s pinned key.");
      setRun((r) => ({ ...r, seal: { bytes: sealed.bytes, ms: sealed.ms, proven: sealed.proven, handle: att.handle } }));

      step = "sign";
      if (typeof q.signArbitrary !== "function") throw new Error("This QoreX build has no message signing (signArbitrary). Update QoreX, then try again.");
      const { digest, message } = await v2Digest(att.handle, voter);
      // The v2 contract (deployed before the rename to Kalpi) rebuilds exactly this text, so it keeps its original words.
      const text = "Secret Tally ballot " + digest;
      const bytes = messagePqSignBytes(QORECHAIN_TESTNET_CHAIN_ID, text);
      if (toHex(bytes) !== message) throw new Error("The contract and QoreSign disagree on the message bytes; not signing.");
      // Builds that sign messages declare "signArbitrary" in capabilities (QoreChain FAQ); older ones refuse before any prompt.
      const res = await q.signArbitrary(QORECHAIN_TESTNET_CHAIN_ID, k.bech32Address, text).catch((err) => {
        if (/not yet supported/i.test(String(err?.message ?? err)) || !hasCapability(q, "signArbitrary")) {
          throw new Error(`This QoreX build does not sign messages yet (signArbitrary: “${String(err?.message ?? err).slice(0, 80)}”). Update QoreX, then try again.`);
        }
        throw err;
      });
      const sig = pqSignatureFrom(res);
      if (!sig) throw new Error("QoreX answered without an ML-DSA-87 signature (it may have signed with the classical key only).");
      if (!mldsa87.verify(hexToBytes(status.publicKey), bytes, sig)) throw new Error("QoreX’s ML-DSA-87 signature does not verify against your registered key.");
      setRun((r) => ({ ...r, sign: { text, sigBytes: sig.length } }));

      step = "relay";
      const r = await fetch("/api/relay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ voter, handle: att.handle, proof: att.proof, publicKey: status.publicKey, signature: toHex(sig) }) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error ?? `The relayer answered HTTP ${r.status}.`);
      setRun((x) => ({ ...x, relay: out }));
    } catch (e) {
      setRun((r) => ({ ...r, failed: step }));
      setError(e.shortMessage ?? e.message);
    } finally {
      setBusy(false);
    }
  }

  const e = poll?.e;
  const proofTx = v2.transactions?.["walletBallot.voter5"];
  return (
    <section className="l-sec" id="judges">
      <header className="l-head l-head-art">
        <div>
          <p className="kicker">Judges’ poll · Kalpi v2</p>
          <h2>Vote with your own <em>QoreX wallet.</em></h2>
          <p>QoreX signs your ballot with your account’s registered ML-DSA-87 key. QoreX cannot send EVM transactions yet, so a relayer pays the gas; it cannot change, redirect or replay your ballot, because Diana checks your key and signature itself.</p>
        </div>
        <img className="obj l-head-obj obj-float" src="/art/3d/sealed-envelope.webp" width="120" height="120" alt="" decoding="async" />
      </header>
      <div className="poll">
        <div className="pnl">
          <div className="pnl-tabs"><span className="pnl-tab on">Cast with QoreX</span><span className="pnl-note">poll #{String(V2_POLL)} · v2</span></div>
          <div className="pnl-body">
            {!installed ? (
              <div className="state state-setup">
                <span className="state-mark">Q</span>
                <div>
                  <h3>QoreX is not installed in this browser</h3>
                  <p>Install QoreX, switch it to testnet, register your ML-DSA-87 key, then reload this page. On a phone, open this page in the QoreX app’s browser.</p>
                  <div className="cell-links"><a className="link" href={QOREX_DOWNLOAD_URLS.chrome}>Chrome ↗</a><a className="link" href={QOREX_DOWNLOAD_URLS.firefox}>Firefox ↗</a><a className="link" href={QOREX_DOWNLOAD_URLS.ios}>iPhone ↗</a><a className="link" href={QOREX_DOWNLOAD_URLS.android}>Android ↗</a></div>
                </div>
              </div>
            ) : (
              <>
                <div className="wallet-row">
                  <ConnectButton.Custom>
                    {({ account, openConnectModal, openAccountModal, mounted }) => (
                      <button className={`btn ${account ? "btn-ghost" : "btn-primary"} btn-sm`} onClick={account ? openAccountModal : openConnectModal} disabled={!mounted}>
                        {account ? <><i className="live" /> {account.displayName}</> : <>Connect QoreX <Arr /></>}
                      </button>
                    )}
                  </ConnectButton.Custom>
                  {isConnected && <span className="net">EVM {short(address, 4)} · ballots are cast from your native qor1 account</span>}
                </div>
                {e && (
                  <div className="choices" role="radiogroup" aria-label="Choose an option">
                    {poll.labels.map((l, i) => <button key={l} role="radio" aria-checked={choice === i} className="choice" onClick={() => setChoice(i)} disabled={busy || !isConnected}><span className="key">{letter(i)}</span>{l}</button>)}
                  </div>
                )}
                <button className="btn btn-primary btn-lg btn-block" onClick={vote} disabled={!isConnected || choice === null || busy || !e || poll.head >= Number(e.closesAt)}>
                  {!isConnected ? "Connect QoreX first" : busy ? "Waiting for QoreX and Diana…" : choice === null ? "Choose an option" : <>Seal, sign in QoreX and cast <Arr /></>}
                </button>
              </>
            )}
            <ol className="steps" aria-live="polite">
              {STEPS.map(([k, title, sub], i) => {
                const done = run[k], failed = run.failed === k, active = busy && !done && !failed && STEPS.slice(0, i).every(([p]) => run[p]);
                return (
                  <li key={k} className={done ? "ok" : failed ? "bad" : active ? "now" : ""}>
                    <span className="tick" aria-hidden="true">{done ? "✓" : failed ? "!" : i + 1}</span>
                    <div>
                      <b>{title}</b><small>{sub}</small>
                      {k === "key" && done && <code>{done.bech32} · key {short(done.keyHash, 6)} · registered and proven</code>}
                      {k === "seal" && done && <code>{n(done.bytes)} bytes in {n(done.ms)} ms{done.proven ? " · ZK proof" : ""} · handle {short(done.handle, 8)}</code>}
                      {k === "sign" && done && <code>“{done.text.slice(0, 40)}…” · ML-DSA-87 signature {n(done.sigBytes)} B · verified against your key</code>}
                      {k === "relay" && done && <code>voteSigned at block {n(done.block)} · {n(done.gasUsed)} gas · ballots now {done.ballots}</code>}
                    </div>
                  </li>
                );
              })}
            </ol>
            {error && <div className="state state-error" role="alert"><span className="state-mark">!</span><div><h3>That step stopped</h3><p>{error}</p></div></div>}
            {run.relay && (
              <div className="verdict">
                <div className="verdict-top"><span className="label">Counted on Diana</span><span className="mono" style={{ color: "#aaa5bb", fontSize: 12 }}>block {n(run.relay.block)}</span></div>
                <p className="verdict-big">Ballot {run.relay.ballots}<small>in the judges’ poll</small></p>
                <p className="verdict-note">Your choice went in encrypted; the count stays hidden until the poll closes and two of three committee nodes sign it open. <b>Your key cannot vote again in this poll.</b></p>
                <span className="mono" style={{ color: "#cdc4ff", fontSize: 12, overflowWrap: "anywhere" }}>EVM transaction {run.relay.hash}</span>
              </div>
            )}
          </div>
        </div>
        <aside className="poll-side">
          <div className="pnl">
            <div className="pnl-tabs"><span className="pnl-tab on">Judges’ poll</span><span className="pnl-note">live</span></div>
            <div className="pnl-body">
              {!e ? <p className="envelope-note"><span className="pulse" /> Reading the v2 contract…</p> : (
                <>
                  <b style={{ fontSize: 17, lineHeight: 1.3 }}>{e.title}</b>
                  <dl className="facts" style={{ gridTemplateColumns: "1fr 1fr" }}>
                    <div><dt>Ballots</dt><dd className="num" style={{ fontSize: 22 }}>{String(e.ballots)}</dd></div>
                    <div><dt>Counts</dt><dd><span className="hidden-pill">sealed</span></dd></div>
                    <div><dt>Closes at block</dt><dd className="mono">{n(e.closesAt)}</dd></div>
                    <div><dt>Blocks left</dt><dd className="mono">{n(Math.max(0, Number(e.closesAt) - poll.head))}</dd></div>
                  </dl>
                </>
              )}
              <div className="cell-links"><a className="tx" href={addr(v2.tally)}>contract {short(v2.tally, 4)} ↗</a>{relay?.relayer && <a className="tx" href={addr(relay.relayer)}>relayer {short(relay.relayer, 4)} ↗</a>}</div>
              {relay === undefined ? null : relay.error ? (
                <p className="warn">{relay.error}</p>
              ) : (
                <p className="envelope-note">Relayer: {relay.balanceQor.slice(0, 5)} test QOR · window {relay.window.live ? `live, ${relay.window.remainingTxs} ballots left` : "reopens on the next ballot"}</p>
              )}
              {proofTx && <p className="envelope-note">First wallet-format ballot (a test voter, signed exactly as QoreX signs): block <span className="mono">{n(proofTx.block)}</span>, {n(proofTx.gasUsed)} gas.</p>}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
