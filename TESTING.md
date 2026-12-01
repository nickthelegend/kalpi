# Testing

Run `./scripts/local.sh verify` from the repository root. It takes the shared heavy lock, attaches to the running Fhish Docker relayer or starts a disposable Docker stack, builds the app contracts, runs Foundry and repeats the five-voter election.

## What the checks prove

| Check | Evidence |
|---|---|
| Eight Foundry contract tests | The suite exercises registered key ownership, ballot signatures, duplicate voting, deadlines, per-voter ballot permissions, bounded options, oracle callbacks and encrypted count operations, plus ballots signed in a QoreX wallet and relayed with `voteSigned` (signed over `@qorechain/qoresign`'s message bytes; a relayer cannot swap, redirect, replay or move them). Foundry uses the Fhish FFI harness with the real QoreChain ML-DSA library. [Tests](packages/contracts/test/SecretTally.t.sol) |
| Five-voter election | Five fresh accounts register keys and cast TFHE-encrypted choices 0, 1, 0, 2, 1. The organiser's peek returns `NotAllowed`, public decryption returns `NotPubliclyDecryptable` and the second vote returns `AlreadyVoted`. [Runner](packages/node/src/e2e.mjs) |
| Threshold reveal and private receipts | The final counts must be **2 / 2 / 1**. Each option needs a settlement receipt with a signing quorum. All five voters must recover their original choice from signed ML-KEM-1024 envelopes. [Machine-readable transcript](docs/proof/local-e2e.json) |

The local devchain implements QoreChain's PQC precompiles with the official crypto library. The Docker relayer runs tfhe-rs and three committee processes. The local deployment uses a trusted dealer and assumes an honest committee majority. [Threat model](docs/THREAT_MODEL.md)

The recorded Docker election passed in **20.1 seconds**. Its five voters added 27 transactions and 22 successful PQC signature checks. The three counts each have a distinct receipt. [Run transcript](docs/proof/local-e2e.json)

## Browser run

Start `./scripts/local.sh app`. From a second terminal in the same checkout, run `python3 scripts/browser-check.py` with Python Playwright and Chrome installed. This check creates a real poll, casts two ballots and advances the local chain to its closing block. It also writes the [submission images](docs/shots/).

The check uses Alice and Bob in one temporary browser profile. It verifies the ciphertext record, sealed turnout, the organiser's refusal, the 1 / 0 / 1 result, three option-specific signer receipts and both voters’ unsealed choices after switching accounts. It checks the voting flow and all four documentation pages for overflow at 375 and 1440 px, then opens the published proof and contract source. The [1600 × 900 cover](docs/shots/featured-16x9.png) uses generated artwork. The ballot, encryption and reveal captures show the live browser election. Each run creates a new poll. Keep a voter's browser profile to retain their private receipt keys.

## Diana verification

Run `node packages/node/src/diana/verify.mjs` from the repository root with workspace dependencies installed. The completed read-only run verified all 44 recorded transactions against Diana RPC and Cosmos REST. The verifier checks the runtime hash and constructor wiring, native and EVM receipts, six account bindings, five `BallotCast` events and three option-specific threshold settlements. It replays both pre-close privacy refusals at block 11,078,686 when the RPC retains that historical state. [Deployment manifest](deployments/diana.json) · [Live transcript](docs/proof/diana-e2e.json)

- The five separately encrypted TFHE inputs were each 16,883 bytes. Diana confirmed five ballot transactions between blocks 11,078,670 and 11,078,686.
- The organiser’s running-count request returned `NotAllowed`. Public decryption returned `NotPubliclyDecryptable`. On-chain turnout was five and the public result array was empty.
- After the block deadline, the organiser closed poll 2. Three distinct oracle requests settled. Every signer bitmap contained at least two committee indices. The **1 / 4 / 0** result matched the clients’ independently counted test choices.
- Each voter requested their own ballot, verified the committee keys and ML-DSA envelope signatures, opened the QoreSeal envelopes with their own recipient key, combined the shares and checked the result privately. The published match flags are client observations. Third parties can replay the five requests and the public aggregate from the chain.

The first poll expired with zero votes while the input gateway returned 503. The successful run used the same six provisioned accounts and existing Secret Tally contract. The Fhish deployer sent 7.2 test QOR plus 0.04217 QOR in native fees and held 42.573309925 QOR immediately afterward. The balance was 39.43214205 QOR at verification block 11,079,255. The organiser spent 0.10 QOR plus a 0.021108 QOR bank fee from its allocation to cover node 0’s relay gas. [Relay funding](https://explore.qore.network/tx/6D9C65E490E6E307A9E688E12D87BA158373FE1A2CABA7DF04C86FF1DBE61D89) The deployer’s 10 QOR reserve and the 15 QOR cap were respected. [Funding receipt](https://explore.qore.network/tx/0B25E8C7BDD02DA3C02275A1A7129D82D08C269B4027F22D1EB1825B8E5C5343)

A production build served the local voting desk and the read-only Diana register. Playwright recorded real browser encryption, refusal, reveal and unsealing locally, and the open and finalised Diana poll from its RPC. Playwright opened the threshold and private-request links against live RPC, checked their event names, blocks and expected signer values, and verified both receipt pages fit at 375 and 1440 px. [Film review](docs/film/REVIEW.md)

The final Foundry run passed all eight tests with zero failures or skips (`voteSigned` added on 1 December 2026). The 66-second H.264/AAC submission film decoded in full at 1,584 frames. [Export measurements and review](docs/film/REVIEW.md)

## QoreX wallet ballots (v2)

- `node packages/node/src/diana/v2.mjs` provisions the relayer, deploys v2 and opens the judges' poll; `v2-ballot.mjs` relays a ballot signed exactly as QoreX signs; `v2-judge.mjs [index]` registers a test judge's ML-DSA-87 key as QoreX derives it.
- `node packages/app/scripts/qorex-e2e.mjs <site> <shotsDir>` drives the real page with `@qorechain/qorex-wallet-mock` (planned profile, real QoreSign signing). It counted ballot 2 locally (block 11,084,605) and ballot 3 on the deployed site through the Vercel relayer (block 11,084,707); each rerun with the same key was refused with "already voted". [Transcript](docs/proof/diana-v2.json)
