// The public site's data: everything is read live from qorechain-diana (EVM chain 9800) and the hosted Fhish
// relayer; the deployment record only supplies addresses and the transaction list to link to the explorer.
import { createPublicClient, decodeAbiParameters, decodeFunctionResult, defineChain, encodeAbiParameters, encodeFunctionData, getAddress, hexToBytes, http, keccak256, parseAbi, parseAbiParameters, toHex } from "viem";
import deployment from "../../../../deployments/diana.json";
import proof from "../../../../docs/proof/diana-e2e.json";
import v2 from "../../../../docs/proof/diana-v2.json";

export { deployment, proof, v2 };
export const RPC = "https://evm-testnet.qore.host";
export const EXPLORER = "https://explore.qore.network";
/** The hosted Fhish relayer for Diana, and the same-origin path this site reaches it by (see vite.config.js, vercel.json). */
export const RELAYER_URL = proof.service?.url ?? null;
export const RELAYER = RELAYER_URL ? "/relayer" : null;
export const POLL_ID = BigInt(deployment.election.id);

export const chain = defineChain({
  id: deployment.chainId,
  name: "qorechain-diana",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
});
export const pub = createPublicClient({ chain, transport: http(RPC, { timeout: 12_000 }), cacheTime: 0 });

export const tallyAbi = parseAbi([
  "function electionCount() view returns (uint256)",
  "function election(uint256 id) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "function labels(uint256 id) view returns (string[])",
  "function tallies(uint256 id) view returns (bytes32[])",
  "function results(uint256 id) view returns (uint64[])",
]);
const oracleAbi = parseAbi([
  "error NotAllowed(bytes32 handle,address account)",
  "error NotPubliclyDecryptable(bytes32 handle)",
  "function requestUserDecryption(bytes32 handle) returns (uint256)",
  "function requestDecryption(bytes32 handle,bytes4 callback) returns (uint256)",
  "function receipts(uint256 id) view returns (bytes32 handle,uint64 plaintext,bytes32 ctDigest,uint64 batchId,uint64 seq,uint256 signers,uint64 settledAt,bytes32 receiptHash)",
]);

const tally = (functionName, args, blockNumber) =>
  pub.readContract({ address: deployment.tally, abi: tallyAbi, functionName, args, blockNumber });

/** The poll as the chain reports it now, plus each count's on-chain oracle receipt. */
export async function loadPoll(id = POLL_ID) {
  const [head, chainId] = await Promise.all([pub.getBlockNumber(), pub.getChainId()]);
  if (chainId !== deployment.chainId) throw new Error(`The RPC answered for chain ${chainId}, not qorechain-diana (${deployment.chainId}).`);
  const [count, e, labels, tallies] = await Promise.all([
    tally("electionCount", [], head),
    tally("election", [id], head),
    tally("labels", [id], head),
    tally("tallies", [id], head),
  ]);
  if (!e.options) throw new Error(`Poll ${id} is missing from the SecretTally contract.`);
  const results = e.finalised ? await tally("results", [id], head) : [];
  const counts = await Promise.all(
    (deployment.election.counts ?? []).map(async (c) => {
      const r = await pub.readContract({ address: deployment.fhish.oracle, abi: oracleAbi, functionName: "receipts", args: [BigInt(c.request)], blockNumber: head });
      const signers = [0, 1, 2].filter((i) => (r[5] >> BigInt(i)) & 1n);
      return { ...c, onChain: { plaintext: Number(r[1]), signers, receiptHash: r[7], settledAt: Number(r[6]) } };
    }),
  );
  return { head: Number(head), count: Number(count), e, labels, tallies, results: results.map(Number), counts };
}

/** Ask Diana (eth_call, nothing is sent) to open a count handle for `account` at `blockNumber`.
 *  kind "private" = requestUserDecryption (the account wants the plaintext for itself);
 *  kind "public"  = requestDecryption (anyone wants it published). */
export async function peek(kind, handle, account, blockNumber) {
  const call = kind === "private"
    ? { functionName: "requestUserDecryption", args: [handle] }
    : { functionName: "requestDecryption", args: [handle, "0x00000000"] };
  try {
    await pub.simulateContract({ address: deployment.fhish.oracle, abi: oracleAbi, account, blockNumber, ...call });
    return { refused: false, name: null, method: call.functionName };
  } catch (e) {
    const name = e.walk?.((x) => x?.data?.errorName)?.data?.errorName;
    return { refused: Boolean(name), name: name ?? null, message: e.shortMessage ?? e.message, method: call.functionName };
  }
}

export async function relayerStatus() {
  if (!RELAYER) return null;
  try {
    const r = await fetch(`${RELAYER}/status`, { signal: AbortSignal.timeout(6000) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export const tx = (record) => record?.explorer ?? (record?.nativeHash ? `${EXPLORER}/tx/${record.nativeHash}` : null);
export const addr = (a) => `${EXPLORER}/address/${a}`;
export const short = (h, n = 6) => (h ? `${h.slice(0, n + 2)}…${h.slice(-4)}` : "—");
export const n = (x) => Number(x).toLocaleString("en");

// ---------------------------------------------------------------- the desk: real in-tab cryptography

const executorAbi = parseAbi([
  "function coprocessorKeyHash() view returns (bytes32)",
  "function inputAttestationDigest(bytes32 inputHandle,bytes32 ctDigest,address user,address app) view returns (bytes32)",
]);
const deskAbi = parseAbi([
  "function ballotDigest(uint256 id,bytes32 inputHandle,address voter) view returns (bytes32)",
  "function vote(uint256 id,bytes32 choice,bytes inputProof,bytes mldsaPublicKey,bytes ballotSignature)",
  "error VotingClosed(uint256 id)",
  "error NotYourChainKey(address voter)",
  "error AlreadyVoted(uint256 id,bytes32 nullifier)",
  "error BadBallotSignature()",
  "error UnknownElection(uint256 id)",
]);
const pqc = () => import("@qorechain/pqc").then((m) => m.mldsa87);

/** A throwaway voter for this tab: a random EVM address and a fresh ML-DSA-87 key pair, never stored. */
export async function visitor() {
  const mldsa87 = await pqc();
  const kp = mldsa87.keygen(crypto.getRandomValues(new Uint8Array(32)));
  const address = toHex(crypto.getRandomValues(new Uint8Array(20)));
  return { address: getAddress(address), kp, pkHash: keccak256(toHex(kp.publicKey)) };
}

let tfhe = null;
let inputKeys = null;
const ZK_SCHEME = "fhish-tfhe-zkv2-1";
/** The relayer's input rule, network key and (for proven inputs) CRS, each checked against the hashes it publishes. */
async function loadInputKeys() {
  const st = await fetch(`${RELAYER}/status`, { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`The Diana relayer status answered HTTP ${r.status}.`))));
  const scheme = st.inputProofScheme ?? "legacy";
  if (scheme !== "legacy" && scheme !== ZK_SCHEME) throw new Error(`The Diana relayer asks for an input scheme this page does not know (${scheme}).`);
  const get = async (route) => {
    const r = await fetch(`${RELAYER}${route}`, { signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`The Diana relayer did not serve ${route} (HTTP ${r.status}).`);
    return new Uint8Array(await r.arrayBuffer());
  };
  const [key, crs] = await Promise.all([get("/keys/public"), scheme === ZK_SCHEME ? get("/keys/crs") : null]);
  if (scheme === ZK_SCHEME && (keccak256(key) !== st.inputKeyHash || keccak256(crs) !== st.inputCrsHash)) {
    throw new Error("The relayer's network key or CRS does not match the hashes it publishes; not encrypting.");
  }
  return { scheme, key, crs, keyBytes: key.length, crsBytes: crs?.length ?? 0 };
}

/** Step 1. Encrypt the choice under Diana's network key in this tab (tfhe 1.8.2 WASM). When the relayer requires
 *  proven inputs (fhish-tfhe-zkv2-1), also build the TFHE zero-knowledge proof bound to the user, app, executor and
 *  chain that will receive it, exactly as the Fhish SDK does. */
export async function sealChoice(choice, { user, app }) {
  if (!RELAYER) throw new Error("Setup required: the deployment record has no Diana relayer URL.");
  tfhe ??= await import("tfhe").then(async (m) => (await m.default(), m));
  inputKeys ??= loadInputKeys().catch((e) => { inputKeys = null; throw e; });
  const k = await inputKeys;
  const limit = 1n << 30n;
  const t = performance.now();
  const pk = tfhe.TfheCompactPublicKey.safe_deserialize(k.key, limit);
  const b = tfhe.CompactCiphertextList.builder(pk);
  b.push_u64(BigInt(choice));
  let list, crs;
  try {
    if (k.scheme === ZK_SCHEME) {
      const domain = keccak256(encodeAbiParameters(parseAbiParameters("string,uint256,address,address,address,uint8"), [ZK_SCHEME, BigInt(deployment.chainId), deployment.fhish.executor, user, app, 5]));
      crs = tfhe.CompactPkeCrs.safe_deserialize(k.crs, limit);
      list = b.build_with_proof_packed(crs, hexToBytes(domain), tfhe.ZkComputeLoad.Verify);
    } else {
      list = b.build();
    }
    const bytes = list.safe_serialize(limit);
    return { hex: toHex(bytes), bytes: bytes.length, ms: Math.round(performance.now() - t), keyBytes: k.keyBytes, proven: k.scheme === ZK_SCHEME, crsBytes: k.crsBytes };
  } finally {
    list?.free?.(); crs?.free?.(); pk.free?.();
  }
}

/** Step 2. The Diana coprocessor expands and attests the ciphertext with its ML-DSA-87 key; we check that
 *  signature here against the key hash pinned in the executor contract. */
export async function attestBallot(sealed, voter, app = deployment.tally) {
  const r = await fetch(`${RELAYER}/input`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Diana's ingress admits only inputs that declare the pinned proof scheme (Fhish a6faa6e).
    body: JSON.stringify({ ty: 5, list: sealed.hex, user: voter, app, scheme: ZK_SCHEME }),
    signal: AbortSignal.timeout(60_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`The Diana relayer refused the ballot: ${j.error ?? `HTTP ${r.status}`}`);
  const [ctDigest, pk, sig] = decodeAbiParameters([{ type: "bytes32" }, { type: "bytes" }, { type: "bytes" }], j.proof);
  const ex = deployment.fhish.executor;
  const [pinned, digest] = await Promise.all([
    pub.readContract({ address: ex, abi: executorAbi, functionName: "coprocessorKeyHash" }),
    pub.readContract({ address: ex, abi: executorAbi, functionName: "inputAttestationDigest", args: [j.handle, ctDigest, voter, app] }),
  ]);
  const mldsa87 = await pqc();
  const ok = keccak256(pk) === pinned && mldsa87.verify(hexToBytes(pk), hexToBytes(digest), hexToBytes(sig));
  return { handle: j.handle, proof: j.proof, ctDigest, sigBytes: (sig.length - 2) / 2, ok, pinned };
}

/** Step 3. Sign the contract's own ballotDigest(poll, handle, voter) with the tab's ML-DSA-87 key and check it. */
export async function signBallot(handle, who) {
  const digest = await pub.readContract({ address: deployment.tally, abi: deskAbi, functionName: "ballotDigest", args: [POLL_ID, handle, who.address] });
  const mldsa87 = await pqc();
  const t = performance.now();
  const sig = mldsa87.sign(who.kp.secretKey, hexToBytes(digest));
  const ok = mldsa87.verify(who.kp.publicKey, hexToBytes(digest), sig);
  return { digest, sig: toHex(sig), sigBytes: sig.length, ms: Math.round(performance.now() - t), ok };
}

/** Step 4. Ask Diana what it would do with this exact ballot (eth_call; nothing is sent, nothing is paid). */
export async function chainVerdict(att, signed, who) {
  try {
    await pub.simulateContract({
      address: deployment.tally, abi: deskAbi, functionName: "vote", account: who.address,
      args: [POLL_ID, att.handle, att.proof, toHex(who.kp.publicKey), signed.sig],
    });
    return { accepted: true, name: null };
  } catch (e) {
    const name = e.walk?.((x) => x?.data?.errorName)?.data?.errorName;
    return { accepted: false, name: name ?? null, message: e.shortMessage ?? e.message };
  }
}

// ---------------------------------------------------------------- v2: the judges' poll, voted from a QoreX wallet

const v2Abi = parseAbi([
  "function election(uint256 id) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "function labels(uint256 id) view returns (string[])",
  "function ballotDigest(uint256 id,bytes32 inputHandle,address voter) view returns (bytes32)",
  "function walletBallotMessage(uint256 id,bytes32 inputHandle,address voter) view returns (bytes)",
  "function voted(uint256 id,bytes32 nullifier) view returns (bool)",
]);
export const V2_POLL = BigInt(v2.poll.id);

export async function loadV2() {
  const [head, e, labels] = await Promise.all([
    pub.getBlockNumber(),
    pub.readContract({ address: v2.tally, abi: v2Abi, functionName: "election", args: [V2_POLL] }),
    pub.readContract({ address: v2.tally, abi: v2Abi, functionName: "labels", args: [V2_POLL] }),
  ]);
  return { head: Number(head), e, labels };
}

/** QoreChain's pqcKeyStatus precompile, read directly: the account's registered ML-DSA-87 key, if any. */
export async function pqcKeyStatus(account) {
  const data = await pub.call({ to: "0x0000000000000000000000000000000000000a02", data: encodeFunctionData({ abi: keyStatusAbi, functionName: "pqcKeyStatus", args: [account] }) });
  if (!data.data || data.data.length < 2 + 128 * 2) throw new Error("The pqcKeyStatus precompile did not answer.");
  const [registered, algorithm, publicKey, proven] = decodeFunctionResult({ abi: keyStatusAbi, functionName: "pqcKeyStatus", data: data.data });
  return { registered, algorithm, publicKey, proven, keyHash: registered ? keccak256(publicKey) : null };
}
const keyStatusAbi = parseAbi(["function pqcKeyStatus(address account) view returns (bool registered,uint8 algorithm,bytes publicKey,bool possessionProven)"]);

export async function v2Digest(handle, voter) {
  const [digest, message, already] = await Promise.all([
    pub.readContract({ address: v2.tally, abi: v2Abi, functionName: "ballotDigest", args: [V2_POLL, handle, voter] }),
    pub.readContract({ address: v2.tally, abi: v2Abi, functionName: "walletBallotMessage", args: [V2_POLL, handle, voter] }),
    Promise.resolve(null),
  ]);
  return { digest, message, already };
}
export const hasVoted = (publicKey) => pub.readContract({ address: v2.tally, abi: v2Abi, functionName: "voted", args: [V2_POLL, keccak256(publicKey)] });
