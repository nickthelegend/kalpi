# Secret Tally

**Votes whose running count nobody can see, not even the organiser.**

Most "private voting" hides counts by promise: the organiser could look and says they won't. Secret Tally hides them
by math, step by step:
- **Ballot:** encrypted in the voter's browser (TFHE) and signed with their post-quantum key (ML-DSA-87).
- **Counting:** the contract adds each ballot into tallies that are ciphertexts, which no key in existence can open
  early.
- **Close:** two of three independent nodes decrypt the totals, and their signatures are checked on chain.
- **Receipt:** every voter can unseal their own ballot, sealed to their ML-KEM-1024 key, and nobody else can.

Category: **Encrypted Apps.** Built on [Fhish](vendor/fhish), the post-quantum FHE coprocessor for QoreChain
(credited, pinned as a submodule).

> **Status (Dec 1 2026).** Runs end to end on one machine:
> - real tfhe-rs, real ML-DSA-87 via QoreChain's pqcVerify precompile, real ML-KEM-1024 via QoreSeal;
> - 6 contract tests;
> - a scripted election ([docs/proof/local-e2e.json](docs/proof/local-e2e.json));
> - the app, checked in the browser.
>
> **The testnet deploy is BLOCKED on test QOR** (the faucet needs Nick's sign-in).

## The four Encrypted Apps requirements

| Requirement | How Secret Tally meets it | Where |
|---|---|---|
| **ML-KEM-1024 encryption** | Each voter's ballot receipt reaches them only as partial decryptions sealed with QoreSeal (ML-KEM-1024 + X25519). The app opens them in the tab | Fhish `kms-node.mjs` (user decryption), `packages/app` |
| **Registered recipient keys** | Voters register their QoreSeal key on chain in Fhish's `SealKeyRegistry`. Nodes seal only to that registered key | `SealKeyRegistry` (Fhish), `ensureSealKey` |
| **ML-DSA key binding** | A ballot counts only if the sender's registered ML-DSA-87 key (`pqcKeyStatus`, proven possession) signed it (`pqcVerify`). The key's hash is the nullifier: one ballot per key. The QoreSeal key is bound to the same ML-DSA-87 key | `SecretTally.vote`, `SealKeyRegistry.register` |
| **Client-side encryption and decryption** | The choice is encrypted in the tab (tfhe 1.8.2 WASM). The receipt is decrypted in the tab: the app verifies two nodes' ML-DSA-87 signatures, opens their envelopes and combines the shares | `packages/app/src/App.jsx` |

## What nobody can do

| Who | Tries to | Result | Shown in |
|---|---|---|---|
| The organiser | read a running count | refused on chain: `NotAllowed` (counts are allowed to the contract only) | e2e, app "Try to peek" |
| Anyone | request a public decryption before close | refused: `NotPubliclyDecryptable` | e2e, test |
| A voter | vote twice with the same key | refused: `AlreadyVoted` | e2e, test |
| An account | vote with someone else's key, or with no registered key | refused: `NotYourChainKey` | test |
| A voter | sign a different ballot than the one sent | refused: `BadBallotSignature` | test |
| One node alone | decrypt a count or a ballot | impossible: each node holds 2 of 3 key shares and the missing one is random. Settling a count needs 2 distinct node signatures | Fhish engine tests, Fhish contract tests |
| Anyone but the voter | read a ballot | only the voter is allowed on it, and partials are sealed to their key | test, e2e |

## The run ([docs/proof/local-e2e.json](docs/proof/local-e2e.json))

The run takes 13 seconds:
- 5 fresh voters register their keys and cast ballots for options 0, 1, 0, 2, 1. Each ballot is encrypted with tfhe
  WASM (16,883 bytes, under 10 ms) and costs about 1.34 M gas, signature checks included.
- The organiser's peek, a public decryption request and a double vote are all refused.
- At close, the three counts are decrypted by 2 of 3 nodes and settled with ML-DSA-87 signatures: **[2, 2, 1]**.
- All five voters unseal exactly the ballot they cast.

## Architecture

```
voter's browser ── tfhe WASM ──► ballot ciphertext ──► Fhish relayer (attests input, ML-DSA-87)
       └── signs (election, ballot, voter) with ML-DSA-87 ──► SecretTally.vote
                                                    │  pqcKeyStatus: is this the voter's registered key?
                                                    │  pqcVerify:    did that key sign this ballot?
                                                    │  nullifier:    has that key voted?
                                                    └─ for each option i: tally_i += select(choice == i, 1, 0)   (Fhish FHE ops)
close() ──► Fhish oracle: decrypt each tally ──► 2-of-3 committee, settlement-proven ──► results on chain
voter ──► "unseal my ballot" ──► 2 nodes' partials sealed to the voter's ML-KEM-1024 key ──► combined in the tab
```

| Package | What |
|---|---|
| `packages/contracts` | `SecretTally.sol` and its tests (Foundry; Fhish contracts via the `fhish/` remapping) |
| `packages/node` | `e2e.mjs` (the scripted election) and `serve.mjs` (the local stack for the app) |
| `packages/app` | The ballot-paper app (Vite + React), using Fhish's client library |
| `vendor/fhish` | Fhish on QoreChain: FHE executor, settlement, committee, oracle, relayer, engine |

## Run it

Needs Node 22+, pnpm, Foundry, and the Fhish engine binary (`cd vendor/fhish/packages/engine && cargo build --release`).

```bash
git submodule update --init && pnpm install
```

```bash
(cd vendor/fhish/packages/contracts && forge build) && (cd packages/contracts && forge test)
```

```bash
node packages/node/src/e2e.mjs
```

```bash
node packages/node/src/serve.mjs
```

```bash
pnpm --filter @secret-tally/app build && pnpm --filter @secret-tally/app preview
```

- `e2e.mjs` runs the scripted election and writes `docs/proof/local-e2e.json`.
- `serve.mjs` runs the local stack with one open election; leave it running.
- The app is served at http://localhost:5191.

Testnet: [docs/DEPLOY.md](docs/DEPLOY.md). Threat model: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).
Tests: [TESTING.md](TESTING.md).

## Credits and original work

- **Fhish on QoreChain** (MIT, Nick's fest build): the FHE coprocessor this app runs on, pinned at `vendor/fhish`.
  Before publishing, the submodule URL is switched from the local path to the public Fhish repository. Fhish itself
  credits the Fhish core (github.com/nickthelegend/kakushi/tree/main/fhe) and Zama's tfhe-rs.
- **QoreChain kits:** `@qorechain/pqc`, `@qorechain/qoreseal`. **Zama tfhe / node-tfhe** WASM, **viem**,
  **Foundry**, **React**, **Vite**.

Everything in `packages/` is new work from this fest.

## License

MIT, Copyright (c) 2026 Nivesh Gajengi.
