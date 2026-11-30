# Testing

Run `./scripts/local.sh verify` from the repository root. It takes the shared heavy lock, attaches to the running Fhish Docker relayer or starts a disposable Docker stack, builds the app contracts, runs Foundry and repeats the five-voter election.

## What the checks prove

| Check | Evidence |
|---|---|
| Six Foundry contract tests | The suite exercises registered key ownership, ballot signatures, duplicate voting, deadlines, per-voter ballot permissions, bounded options, oracle callbacks and encrypted count operations. Foundry uses the Fhish FFI harness with the real QoreChain ML-DSA library. [Tests](packages/contracts/test/SecretTally.t.sol) |
| Five-voter election | Five fresh accounts register keys and cast TFHE-encrypted choices 0, 1, 0, 2, 1. The organiser's peek returns `NotAllowed`, public decryption returns `NotPubliclyDecryptable` and the second vote returns `AlreadyVoted`. [Runner](packages/node/src/e2e.mjs) |
| Threshold reveal and private receipts | The final counts must be **2 / 2 / 1**. Each option needs a settlement receipt with a signing quorum. All five voters must recover their original choice from signed ML-KEM-1024 envelopes. [Machine-readable transcript](docs/proof/local-e2e.json) |

The local devchain implements QoreChain's PQC precompiles with the official crypto library. The Docker relayer runs tfhe-rs and three committee processes. The local deployment uses a trusted dealer and assumes an honest committee majority. [Threat model](docs/THREAT_MODEL.md)

The recorded Docker election passed in **20.1 seconds**. Its five voters added 27 transactions and 22 successful PQC signature checks. The three counts each have a distinct receipt. [Run transcript](docs/proof/local-e2e.json)

## Browser run

Start `./scripts/local.sh app`. From a second terminal in the same checkout, run `python3 scripts/browser-check.py` with Python Playwright and Chrome installed. This check creates a real poll, casts two ballots and advances the local chain to its closing block. It also writes the [submission images](docs/shots/).

The check uses Alice and Bob in one temporary browser profile. It verifies the ciphertext record, sealed turnout, the organiser's refusal, the 1 / 0 / 1 result, three option-specific signer receipts and both voters’ unsealed choices after switching accounts. It checks the voting flow and all four documentation pages for overflow at 375 and 1440 px, then opens the published proof and contract source. The [1600 × 900 cover](docs/shots/featured-16x9.png) uses generated artwork. The ballot, encryption and reveal captures show the live browser election. Each run creates a new poll. Keep a voter's browser profile to retain their private receipt keys.

## Testnet

**Diana deployment is BLOCKED** until the deployer and voters receive test QOR from Nick's authenticated faucet session. The browser needs QoreX ML-DSA-87 signing and a Diana deployment configuration. [Nick's handoff](docs/NICK.md)
