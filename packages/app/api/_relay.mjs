// The Secret Tally relayer: submits ballots signed in a voter's own QoreX wallet to SecretTally.voteSigned on
// qorechain-diana. QoreX signs messages with the account's registered ML-DSA-87 key but cannot send EVM transactions
// yet, so this account pays the gas. It cannot change, redirect or replay a ballot: the contract checks the voter's
// registered key (pqcKeyStatus) and wallet signature (pqcVerify) over a message that binds the encrypted input,
// which the coprocessor attested to this relayer. Every ballot is simulated first; a refused one costs nothing.
//
// Configuration: RELAYER_EVM_KEY and RELAYER_MLDSA_SEED (hex, in the deployment's secret environment, never logged),
// plus the public _config.json written from docs/proof/diana-v2.json.
import { createHash } from "node:crypto";
import { createPublicClient, createWalletClient, defineChain, formatEther, http, isAddress, isHex, keccak256, parseAbi, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { addressFromPublicKey, classicalKeyFromPrivate, encodeAny, fromHex, pqKeyFromSeed, signHybrid } from "@qorechain/qoresign";
import { broadcastTx, simulateTx } from "@qorechain/qoresign/network";

const RPC = "https://evm-testnet.qore.host";
const REST = "https://api-testnet.qore.host";
const CHAIN_ID = "qorechain-diana";
const diana = defineChain({ id: 9800, name: "qorechain-diana", nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 }, rpcUrls: { default: { http: [RPC] } } });
const pub = createPublicClient({ chain: diana, transport: http(RPC, { timeout: 15_000 }), cacheTime: 0 });
export const tallyAbi = parseAbi([
  "function voteSigned(uint256 id,address voter,bytes32 choice,bytes inputProof,bytes mldsaPublicKey,bytes walletSignature)",
  "function election(uint256 id) view returns ((address organiser,string title,uint8 options,uint64 closesAt,uint64 ballots,bool closed,uint8 pending,bool finalised))",
  "error VotingClosed(uint256 id)",
  "error NotYourChainKey(address voter)",
  "error AlreadyVoted(uint256 id,bytes32 nullifier)",
  "error BadBallotSignature()",
  "error UnknownElection(uint256 id)",
  "error BadInputHandle()",
  "error BadInputSignature()",
  "error PqcPrecompileNotActive(address precompile)",
]);
const WINDOW = { txs: 60n, blocks: 17_280n, allowanceUqor: "2000000" };

export class RelayError extends Error {
  constructor(status, message, name) { super(message); this.status = status; this.code = name; }
}

function relayer(env) {
  const evmKey = env.RELAYER_EVM_KEY?.trim(), seed = env.RELAYER_MLDSA_SEED?.trim();
  if (!evmKey || !seed) throw new RelayError(503, "Setup required: the relayer keys are not configured on this deployment.", "SetupRequired");
  const account = privateKeyToAccount(evmKey.startsWith("0x") ? evmKey : `0x${evmKey}`);
  const classical = classicalKeyFromPrivate(fromHex(evmKey.replace(/^0x/, "")), "eth_secp256k1");
  const pq = pqKeyFromSeed(fromHex(seed.trim().replace(/^0x/, "")));
  const sender = addressFromPublicKey(classical.publicKey, classical.type);
  return { account, classical, pq, sender, wallet: createWalletClient({ account, chain: diana, transport: http(RPC, { timeout: 20_000 }) }) };
}

async function rest(route) {
  const r = await fetch(REST + route, { signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new RelayError(502, `QoreChain REST answered HTTP ${r.status} for ${route.split("/").slice(0, 5).join("/")}`, "Upstream");
  return r.json();
}

export async function status(env, cfg) {
  const r = relayer(env);
  const [balance, w, e] = await Promise.all([
    pub.getBalance({ address: r.account.address }),
    rest("/qorechain/pqc/v1/evm_window/" + r.sender.bech32),
    pub.readContract({ address: cfg.tally, abi: tallyAbi, functionName: "election", args: [BigInt(cfg.poll)] }),
  ]);
  return {
    relayer: r.account.address, native: r.sender.bech32, tally: cfg.tally, poll: cfg.poll,
    balanceQor: formatEther(balance),
    window: w.found ? { live: w.live, remainingTxs: Number(w.remaining_txs ?? 0), remainingBlocks: Number(w.remaining_blocks ?? 0), expiryBlock: Number(w.expiry_height) } : { live: false },
    poll_: { ballots: Number(e.ballots), closesAt: Number(e.closesAt), closed: e.closed },
    ready: balance > parseEther("0.2"),
  };
}

// ---- protobuf helpers for the one native message the relayer sends (MsgOpenEVMWindow), as in packages/node/src/diana/native.mjs
function varint(value) {
  let n = BigInt(value);
  const out = [];
  while (n > 127n) { out.push(Number(n & 127n) | 128); n >>= 7n; }
  out.push(Number(n));
  return Buffer.from(out);
}
const field = (num, v) => (typeof v === "bigint" ? Buffer.concat([varint(num * 8), varint(v)]) : (() => { const b = Buffer.from(v); return Buffer.concat([varint(num * 8 + 2), varint(b.length), b]); })());
const message = (...p) => Buffer.concat(p);

/** Reopen the relayer's EVM window (hybrid-signed with its ML-DSA-87 key): only calls to the tally, bounded tx count and fees. */
async function openWindow(r, tally) {
  const { account } = await rest("/cosmos/auth/v1beta1/accounts/" + r.sender.bech32);
  const acct = account.base_account ?? account;
  const msg = { typeUrl: "/qorechain.pqc.v1.MsgOpenEVMWindow", value: message(field(1, r.sender.bech32), field(2, WINDOW.blocks), field(3, WINDOW.txs), field(4, WINDOW.allowanceUqor), field(6, tally)) };
  const bodyBytes = message(field(1, encodeAny(msg)));
  const pubKey = encodeAny({ typeUrl: "/cosmos.evm.crypto.v1.ethsecp256k1.PubKey", value: field(1, r.classical.publicKey) });
  const sequence = BigInt(acct.sequence);
  const signerInfo = message(field(1, pubKey), field(2, field(1, field(1, 1n))), ...(sequence ? [field(3, sequence)] : []));
  const sign = (gas) => signHybrid({
    chainId: CHAIN_ID, mode: "hybrid", classicalKey: r.classical, pqKey: r.pq, bodyBytes,
    authInfoBytes: message(field(1, signerInfo), field(2, message(field(1, message(field(1, "uqor"), field(2, String((gas + 9n) / 10n)))), field(2, gas)))),
    accountNumber: BigInt(acct.account_number), signBytesVersion: "v2",
  }).txBytes;
  const sim = await simulateTx({ rest: REST, txBytes: sign(850000n), exactSimulation: true });
  const gas = (sim.gasUsed * 110n + 99n) / 100n + 5000n;
  if ((gas + 9n) / 10n > 200000n) throw new RelayError(502, "The window transaction fee is above the relayer's limit.", "FeeLimit");
  const txBytes = sign(gas);
  const hash = createHash("sha256").update(txBytes).digest("hex").toUpperCase();
  const sent = await broadcastTx({ rest: REST, txBytes });
  if (sent.code !== 0) throw new RelayError(502, `QoreChain refused the window transaction (code ${sent.code}).`, "WindowRefused");
  for (let i = 0; i < 20; i++) {
    await new Promise((res) => setTimeout(res, 1500));
    const w = await rest("/qorechain/pqc/v1/evm_window/" + r.sender.bech32);
    if (w.live && Number(w.remaining_txs) > 0) return hash;
  }
  throw new RelayError(504, "The relayer's new EVM window did not appear in time; try again in a minute.", "WindowPending");
}

const hex = (v, bytes) => typeof v === "string" && isHex(v) && (bytes ? v.length === 2 + bytes * 2 : v.length > 2);

/** Validate, simulate, ensure the window and submit one wallet-signed ballot. Returns the transaction record. */
export async function relayBallot(env, cfg, body) {
  const { voter, handle, proof, publicKey, signature } = body ?? {};
  if (!isAddress(voter ?? "")) throw new RelayError(400, "voter must be a 20-byte address.", "BadRequest");
  if (!hex(handle, 32)) throw new RelayError(400, "handle must be the 32-byte attested input handle.", "BadRequest");
  if (!hex(proof)) throw new RelayError(400, "proof must be the coprocessor's input proof (hex).", "BadRequest");
  if (!hex(publicKey, 2592)) throw new RelayError(400, "publicKey must be the voter's 2,592-byte ML-DSA-87 key.", "BadRequest");
  if (!hex(signature, 4627)) throw new RelayError(400, "signature must be the 4,627-byte ML-DSA-87 wallet signature.", "BadRequest");
  const r = relayer(env);
  const call = { address: cfg.tally, abi: tallyAbi, functionName: "voteSigned", args: [BigInt(cfg.poll), voter, handle, proof, publicKey, signature], account: r.account.address };
  try {
    await pub.simulateContract(call);
  } catch (e) {
    const name = e.walk?.((x) => x?.data?.errorName)?.data?.errorName;
    throw new RelayError(422, name ? `Diana refused this ballot: ${name}.` : `Diana refused this ballot: ${e.shortMessage ?? e.message}`, name ?? "Refused");
  }
  const w = await rest("/qorechain/pqc/v1/evm_window/" + r.sender.bech32);
  let windowTx = null;
  if (!w.found || !w.live || Number(w.remaining_txs ?? 0) < 1 || Number(w.remaining_blocks ?? 0) < 30) windowTx = await openWindow(r, cfg.tally);
  const gasPrice = await pub.getGasPrice();
  if (gasPrice > 150_000_000_000n) throw new RelayError(503, "Diana's gas price is above the relayer's limit right now.", "GasPrice");
  const estimate = await pub.estimateContractGas(call);
  const gas = (estimate * 120n) / 100n + 5000n;
  if (gas * gasPrice > parseEther("0.4")) throw new RelayError(503, "This ballot would cost more than the relayer's per-ballot limit.", "FeeLimit");
  const hash = await r.wallet.writeContract({ ...call, account: r.account, gas, gasPrice, type: "legacy" });
  const rc = await pub.waitForTransactionReceipt({ hash, timeout: 45_000, pollingInterval: 1500 });
  if (rc.status !== "success") throw new RelayError(502, `The ballot transaction reverted (${hash}).`, "Reverted");
  const e = await pub.readContract({ address: cfg.tally, abi: tallyAbi, functionName: "election", args: [BigInt(cfg.poll)], blockNumber: rc.blockNumber });
  return { hash, block: Number(rc.blockNumber), gasUsed: String(rc.gasUsed), feeQor: formatEther(rc.gasUsed * rc.effectiveGasPrice), ballots: Number(e.ballots), windowTx, voter, nullifier: keccak256(publicKey) };
}
