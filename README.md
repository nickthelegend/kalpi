# Secret Tally

**Run a poll with encrypted ballots so voters can choose before anyone sees the running totals.**

| Encrypted Apps requirement | What a voter can verify | Evidence |
|---|---|---|
| ML-KEM-1024 | Committee nodes seal their partial decryptions to the voter's ML-KEM-1024 + X25519 recipient key. | [Envelope creation](vendor/fhish/packages/node/src/kms-node.mjs) |
| Registered recipient keys | Nodes look up the voter's registered QoreSeal key before returning a ballot receipt. | [On-chain registry](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Node lookup](vendor/fhish/packages/node/src/kms-node.mjs) |
| ML-DSA key binding | The registered ML-DSA-87 key authorises the recipient key and signs the ballot. Its hash can vote once per poll. | [Registration checks](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Ballot checks](packages/contracts/src/SecretTally.sol) |
| Client-side encryption and decryption | The tab encrypts a choice with TFHE WASM. It later verifies committee signatures, opens the voter's envelopes and combines the shares. | [Ballot interface](packages/app/src/App.jsx) · [Browser crypto](vendor/fhish/packages/dashboard/src/lib/fhish.js) |

## Verify in 5 minutes

With the ballot desk running, open the illustrated guides at [How it works](http://localhost:5191/docs/how-it-works), [Verify in 5 minutes](http://localhost:5191/docs/verify), [Threat model](http://localhost:5191/docs/threat-model) and [API reference](http://localhost:5191/docs/api). To review the checked-in evidence directly:

1. Open the [election transcript](docs/proof/local-e2e.json). Find five ciphertext sizes, the organiser's refused peek and the refused second vote.
2. Follow the three settlement receipts. Check the signer indices, receipt hashes and final counts of **2 / 2 / 1**. Compare each voter's unsealed choice with the ballot they cast.
3. On a prepared machine, run `./scripts/local.sh verify` to repeat the election, or `./scripts/local.sh app` to open a fresh ballot desk at <http://localhost:5191>. [Local setup](#run-it) · [Testing](TESTING.md)

![A live poll with one ballot cast and its option counts still hidden](docs/shots/featured-16x9.png)

[375 px ballot](docs/shots/ballot-375.png) · [1440 px threshold reveal and voter receipt](docs/shots/reveal-1440.png) · [Film plan](docs/FILM.md)

Built on [Fhish](vendor/fhish) for QoreChain's *Build Before Q-Day*, Encrypted Apps track. The demo runs on the local QoreChain devchain. **Testnet deployment is BLOCKED** pending test QOR for the deployer and voters. The browser also needs a QoreX integration for ML-DSA ballot signing on Diana. [Deployment notes](docs/DEPLOY.md)

## What nobody can do

| Who | Tries to | Result | Shown in |
|---|---|---|---|
| The organiser | read a running count | refused on chain: `NotAllowed` (counts are allowed to the contract only) | e2e, app “Try to peek as organiser” |
| Anyone | request a public decryption before close | refused: `NotPubliclyDecryptable` | e2e, test |
| A voter | vote twice with the same key | refused: `AlreadyVoted` | e2e, test |
| An account | vote with someone else's key, or with no registered key | refused: `NotYourChainKey` | test |
| A voter | sign a different ballot than the one sent | refused: `BadBallotSignature` | test |
| One node alone | decrypt a count or a ballot | impossible: each node holds 2 of 3 key shares and the missing one is random. Settling a count needs 2 distinct node signatures | Fhish engine tests, Fhish contract tests |
| Anyone but the voter | read a ballot | only the voter is allowed on it, and partials are sealed to their key | test, e2e |

## The run ([docs/proof/local-e2e.json](docs/proof/local-e2e.json))

The transcript records each step.

- 5 fresh voters register their keys and cast ballots for options 0, 1, 0, 2, 1. Each ballot is encrypted with tfhe
  WASM. The transcript records the ciphertext length, elapsed encryption time and gas used for each ballot.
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

Requires Node 22+, pnpm, Foundry, a running Docker engine and the locally built `fhish-relayer:local` image. Initialise the pinned submodule and install workspace dependencies. This checkout currently uses a local submodule URL.

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
./scripts/local.sh verify
./scripts/local.sh app
```

On this Mac the local image is in Colima. With Colima running, select it for the command with `DOCKER_CONTEXT=colima ./scripts/local.sh app` (or `verify`).

The launcher reuses a running Fhish Docker relayer on the standard localhost ports. Otherwise it starts a private development stack from the installed image. Ctrl-C stops services started by the launcher and removes its disposable development volumes. A reused stack stays up. The app starts with an empty poll desk on a fresh deployment. Create a poll in the browser, cast a ballot, advance to the closing block and reveal the result. Keep the terminal open while using the app.

## Credits and original work

- **Fhish on QoreChain** (MIT, Nick's fest build): the FHE coprocessor this app runs on, pinned at `vendor/fhish`.
  Before publishing, the submodule URL is switched from the local path to the public Fhish repository. Fhish itself
  credits the Fhish core (github.com/nickthelegend/kakushi/tree/main/fhe) and Zama's tfhe-rs.
- **QoreChain kits:** `@qorechain/pqc`, `@qorechain/qoreseal`. **Zama tfhe / node-tfhe** WASM, **viem**,
  **Foundry**, **React**, **Vite**.

Everything in `packages/` is new work from this fest.

## License

MIT, Copyright (c) 2026 Nivesh Gajengi.
