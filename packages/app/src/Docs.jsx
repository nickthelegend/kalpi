import transcriptUrl from "../../../docs/proof/local-e2e.json?url&no-inline";
import contractUrl from "../../contracts/src/SecretTally.sol?url&no-inline";
import { AppBar, Footer, useLive } from "./public/Public.jsx";
import "./docs.css";

const pages = [
  { slug: "how-it-works", title: "How it works", art: "sealed-envelope", intro: "Follow a ballot from the voter’s browser to the public count.", body: How },
  { slug: "verify", title: "Verify in 5 minutes", art: "receipt", intro: "Trace five ballots through a recorded local election. You can check the evidence with just a browser.", body: Verify },
  { slug: "threat-model", title: "Threat model", art: "threshold-disc", intro: "Which details stay private, who holds the keys, and where the guarantees end.", body: Threat },
  { slug: "api", title: "API reference", art: "register-book", intro: "Read a poll, submit an encrypted ballot and match each final count to its oracle receipt.", body: Api },
];

function How() {
  return <>
    <h2>Set the question</h2>
    <p>The organiser publishes a question, two to eight options and a voting window measured in blocks. Everyone sees the same ordered labels. Each option starts with an encrypted count of zero.</p>
    <h2>Seal one choice</h2>
    <p>The voter selects an option. TFHE in the browser encrypts its zero-based index. The relayer attests the ciphertext and the voter signs a digest binding that input to their address, poll, contract and chain with their registered ML-DSA-87 key.</p>
    <p>The contract checks the key and signature, then marks the key hash as used in this poll. For each option it adds an encrypted one for a match or zero otherwise. Turnout increases by one. An out-of-range index contributes a blank ballot.</p>
    <h2>Open the count</h2>
    <p>At the closing block, anyone can call <code>close</code>. Each option gets a separate decryption request. After settlement, two of three committee nodes can attest the count. The oracle calls back with each result. The poll becomes final when every option has a receipt.</p>
    <h2>Read your own receipt</h2>
    <p>Choose <strong>Unseal my ballot</strong> in the browser profile that voted. The nodes check the permission on that ballot and seal their partial decryptions to the registered recipient key. The browser verifies signatures, opens the envelopes and combines the shares to recover the choice.</p>
  </>;
}

function Verify() {
  return <>
    <a className="doc-action" href={transcriptUrl}>Open the election transcript <span aria-hidden="true">↗</span></a>
    <h2>Find the five ballots</h2>
    <p>Open the JSON and search for <code>ciphertextBytes</code>. Five voter records each carry a nonzero ciphertext length and gas used. Search for <code>refusals</code> and check all three responses.</p>
    <dl className="definitions">
      <dt>NotAllowed</dt><dd>The organiser requested a private decryption of a running count.</dd>
      <dt>NotPubliclyDecryptable</dt><dd>A public decryption was requested before close.</dd>
      <dt>AlreadyVoted</dt><dd>The same registered key tried to cast a second ballot.</dd>
    </dl>
    <h2>Match each option to a receipt</h2>
    <p>Find <code>results</code>. The values are 2, 2 and 1 in option order. In the adjoining <code>receipts</code> array, match each <code>option</code> to its <code>value</code>. Check that each request ID and receipt hash is distinct, and that each signer list names at least two distinct nodes.</p>
    <h2>Check the private return</h2>
    <p>Search for <code>unsealed</code>. Compare each value to <code>voted</code> in the same row. The five test voters deliberately disclose their choices here so the comparison can be repeated. Ordinary ballots keep that comparison in the voter’s browser.</p>
    <h2>Repeat on a prepared machine</h2>
    <p>The transcript records one run. To verify independently, run the following from the repository root with the workspace dependencies, Foundry, Docker and the local relayer image installed.</p>
    <pre><code>./scripts/local.sh verify</code></pre>
    <p>The runner executes the contract tests and checks the refusals, threshold results and private receipts against a fresh local election. For an interactive run, use <code>./scripts/local.sh app</code> and open the ballot desk.</p>
  </>;
}

function Threat() {
  return <>
    <h2>What an observer can see</h2>
    <p>The question, options, voter addresses, ballot times, key hashes and turnout are public. A tally handle identifies an encrypted value. During voting only the contract has permission on the counts. After close, individual option totals can become visible as their callbacks arrive.</p>
    <h2>Who can open a ballot</h2>
    <p>Under the committee assumptions, a single node cannot decrypt it. Signed partials for a voter are sealed to that voter’s registered ML-KEM-1024 and X25519 recipient keys. Someone with access to the voter’s unlocked profile can use its keys. Losing that profile can mean losing access to the private receipt.</p>
    <h2>What the election assumes</h2>
    <p>The local setup trusts the key dealer and assumes an honest majority of the three committee members. Two colluding nodes break the confidentiality assumption. Fewer than two available nodes delay reveal. Settlement relies on challenges to incorrect computation during the challenge window. Inputs lack a post-quantum proof of plaintext knowledge.</p>
    <h2>Who gets a vote</h2>
    <p>A registered key can vote once per poll. A person can control multiple keys. An election requiring one vote per eligible person needs a separate eligibility mechanism. A voter can also show their decrypted choice to someone else, so coercion and vote buying remain possible.</p>
    <h2>Where this build runs</h2>
    <p>The account picker uses public development accounts. A local RPC operator controls the chain and its block clock. The <a href="/diana">Diana register</a> reads the deployed contract. The operator CLI signs with registered Diana keys. Browser-wallet ballot signing on Diana still needs a QoreX integration.</p>
  </>;
}

function Api() {
  return <>
    <a className="doc-action" href={contractUrl}>Open the Solidity source <span aria-hidden="true">↗</span></a>
    <h2>Connect to the local contract</h2>
    <p>Start <code>./scripts/local.sh app</code>. Use the <code>tally</code> address in <code>deployments/local.json</code> with the ABI in <code>packages/contracts/out/SecretTally.sol/SecretTally.json</code>. The EVM JSON-RPC endpoint is <code>http://127.0.0.1:8645</code>, chain ID <code>98000</code>.</p>
    <pre><code>{'cast call "$TALLY" \'electionCount()(uint256)\' \\\n  --rpc-url http://127.0.0.1:8645'}</code></pre>
    <p>Set <code>TALLY</code> to the local contract address first. A fresh deployment returns zero. Poll IDs start at one.</p>
    <h2>Read the register</h2>
    <dl className="definitions">
      <dt>election(id) · labels(id)</dt><dd>Read the organiser, title, option count, closing block, turnout, closed flag, pending callbacks and finalised flag. Labels are returned in option order.</dd>
      <dt>tallies(id) · results(id)</dt><dd>Read encrypted handles during voting. Treat the uint64 results as complete only once <code>election(id).finalised</code> is true.</dd>
      <dt>ballotOf(id, voter) · voted(id, keyHash)</dt><dd>Read the ballot handle for an address and whether a registered key hash has voted. A zero handle means that address has no recorded ballot.</dd>
    </dl>
    <h2>Use the encryption services</h2>
    <p>The local coprocessor listens on port 8701. The three committee nodes listen on ports 8710, 8711 and 8712. Each service exposes <code>GET /status</code>.</p>
    <dl className="definitions">
      <dt>GET /keys/public</dt><dd>Fetch the binary compact TFHE public key from the coprocessor. The browser encrypts the zero-based option index as an unsigned 64-bit integer.</dd>
      <dt>POST /input</dt><dd>Send JSON to the coprocessor with <code>ty</code> set to 5, <code>list</code> containing the hex-encoded ciphertext list, <code>user</code> set to the sending address and <code>app</code> set to the tally address. Use the returned <code>handle</code> and <code>proof</code> when casting.</dd>
      <dt>POST /user-decrypt</dt><dd>First call the oracle’s <code>requestUserDecryption(handle)</code> from the voter address. Send its request ID as a decimal string in the JSON field <code>id</code> to the committee nodes. The browser checks their signatures and opens two sealed responses using the registered recipient keys.</dd>
    </dl>
    <h2>Write a ballot</h2>
    <dl className="definitions">
      <dt>createElection(string, string[], uint64)</dt><dd>Pass a question, two to eight labels and the duration in blocks. Read the new ID and deadline from <code>ElectionCreated</code>.</dd>
      <dt>ballotDigest(uint256, bytes32, address)</dt><dd>Read the digest for the election ID, attested encrypted input handle and sending address. Sign its bytes with the sender’s registered ML-DSA-87 key.</dd>
      <dt>vote(uint256, bytes32, bytes, bytes, bytes)</dt><dd>Send the ID, encrypted uint64 handle, input proof, registered public key and ballot signature before the closing block. A successful transaction emits <code>BallotCast</code>.</dd>
      <dt>close(uint256)</dt><dd>Anyone can submit this at or after the closing block. <code>Closed</code> starts one request per option. A second close reverts.</dd>
    </dl>
    <h2>Check settlement</h2>
    <p>Filter <code>Counted</code> events by tally contract and poll ID. For each event read <code>receipts(requestId)</code> on the Fhish oracle. Match plaintext and block against the event and decode the signer bitmap (bits 0–2). Use the option index to pair the count with its label. <code>Finalised</code> carries the complete ordered array.</p>
  </>;
}

export default function Docs() {
  const live = useLive();
  const slug = location.pathname.replace(/^\/docs\/?|\/$/g, "") || "how-it-works";
  const page = pages.find(item => item.slug === slug);
  const next = page && pages[pages.indexOf(page) + 1];
  document.title = (page?.title ?? "Page not found") + " · Secret Tally";
  return <div className="site">
    <AppBar live={live} docs />
    <div className="wrap book-layout">
      <aside className="book-index">
        <p className="book-label">Documentation</p>
        <nav aria-label="Documentation">{pages.map(item =>
          <a key={item.slug} href={"/docs/" + item.slug} aria-current={item === page ? "page" : undefined}>{item.title}</a>
        )}</nav>
      </aside>
      {page ? <main id="main" className="chapter">
        <header className="chapter-head">
          <div><p className="kicker">Secret Tally docs</p><h1>{page.title}</h1><p>{page.intro}</p></div>
          <img src={"/art/3d/" + page.art + ".webp"} width="640" height="640" alt="" />
        </header>
        <article className="chapter-body"><page.body />
          <a className="chapter-next" href={next ? "/docs/" + next.slug : "/"}>{next ? next.title : "Back to the live poll"} <span aria-hidden="true">→</span></a>
        </article>
      </main> : <main id="main" className="chapter"><div className="state"><span className="state-mark">?</span><div><h3>Page not found</h3><p>Choose a guide from the documentation index.</p></div></div></main>}
    </div>
    <Footer />
  </div>;
}
