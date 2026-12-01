# Kalpi deployments

| Deployment | Poll | Replayable evidence |
|---|---|---|
| Diana full-count poll | Poll 2 at `0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca` | [Manifest](../deployments/diana.json) · [44 transactions and voter observations](proof/diana-e2e.json) |
| Diana QoreX-compatible contract | Poll 1 at `0x6b1ccb60ddda5d69199f08302e8ae45668432a88`, closes at block 11,914,275 | [Deployment and recorded ballots](proof/diana-v2.json) |
| Diana KalpiPoll | Winner-only poll 1 at `0x4b017ff36b2cb40e268819aa2a1b4c5735877f63` | [Funding, creation, ballots and close](proof/diana-winner.json) · [Public verifier](../packages/node/src/diana/verify-winner.mjs) |

The addresses use EVM chain ID 9800. Select Testnet in the explorer. The transcript records both the EVM hash and the native explorer hash for EVM submissions. Each deployment keeps its own address, ABI and signing domain. [Transaction indexing](../packages/node/src/diana/session.mjs) · [Deprecated signing alias](../packages/contracts/src/SecretTally.sol)

## Replay without signing

Install the workspace dependencies and run either public verifier from the repository root.

```sh
node packages/node/src/diana/verify-winner.mjs
node packages/node/src/diana/verify.mjs
```

The winner verifier reads the mined refusal, all five voter nullifiers, every public grant and request by this poll contract during the run, the quorum bitmap and the settlement receipt. The full-count verifier uses the historical blocks for the pre-close calls when the RPC retains the state. [Winner verifier](../packages/node/src/diana/verify-winner.mjs) · [Full-count verifier](../packages/node/src/diana/verify.mjs)

## Operator checkout

The winner runner uses a local Fhish operator checkout at `../fhish-qore` or `FHISH_DIANA_ROOT`. It checks the deployed runtimes, gateway identity, committee identities, network public key and proof parameters. The registered organiser and five voter identities come from the original private `.data/diana-election/` directory. The sponsor signs from the Fhish deployer key and its registered native signing seed. Keep credentials in their existing locations. [Runner](../packages/node/src/diana/winner.mjs) · [Native signature and fee simulation](../packages/node/src/diana/native.mjs)

```sh
(cd packages/contracts && forge build)
node packages/node/src/diana/winner.mjs
```

The operator sends the allocation once, opens a creation window, deploys KalpiPoll, scopes the remaining calls to its address and relays five independently encrypted choices signed by five registered keys. Closing submits the winning handle. The runner journals hashes before broadcast, resumes the same poll and records public explorer links. The 3 QOR checks cover the deployer debit and the operator fees plus worker gas transfers. The transcript lists the worker top-ups separately. [Transaction journal](proof/diana-winner.json) · [Signing and accounting](../packages/node/src/diana/winner.mjs)

## Local verification

The pinned Fhish relayer accepts its local compact input format. The hosted Diana winner runner uses Fhish's domain-bound input proofs. The two earlier public transcripts describe the gateway policy at the time of their runs. [Local runner](../packages/node/src/e2e.mjs) · [Diana runner](../packages/node/src/diana/winner.mjs) · [Test commands](../TESTING.md)
