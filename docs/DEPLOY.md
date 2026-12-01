# Deploying Secret Tally

Secret Tally uses the existing Fhish Diana executor, oracle, committee, settlement and seal registry. The standalone voting contract lives at `0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca`. Its bytecode hash, constructor arguments and native and EVM transaction IDs are in the [manifest](../deployments/diana.json).

## Read the deployment

Select Testnet in the QoreChain explorer. The public explorer indexes an EVM transaction by its native Cosmos transaction ID. The transcript includes both IDs and the block. Run `node packages/node/src/diana/verify.mjs` for a credential-free verification. [Diana transcript](proof/diana-e2e.json)

## Operator checkout

From the project root, with the workspace dependencies and Foundry artifacts present:

1. `node packages/node/src/diana/provision.mjs` resumes the account and deployment journal. Funding uses a hybrid bank send from the Fhish deployer. The script checks the balance, the 10 QOR reserve and the 15 QOR ceiling before sending. The organiser opens a one-creation window. Each participant then opens a scoped window for Secret Tally, the oracle and the seal registry.
2. Fresh participant keys and ciphertexts live under the gitignored, private `.data/diana-election/` directory. Keep the original directory for this election. `FHISH_DIANA_ROOT` points to the matching Fhish operator checkout and defaults to `../fhish-qore`. Its manifest, deployer and public ceremony files are read by path.
3. `node packages/node/src/diana/election.mjs --open-only` creates the poll and verifies two pre-close refusals. Run `node packages/node/src/diana/election.mjs --resume-expired` with the services online to submit the five encrypted inputs, wait for the actual closing block, close, check quorum signatures and privately compare each opened ballot. The runner retains the opening receipt of any expired empty poll before opening its successor. `FHISH_DIANA_RELAYER` and `FHISH_DIANA_NODES` can select an active gateway and a comma-separated list of committee URLs. For the loopback deployment these use ports 8820 and 8821–8823.
4. If the recorded scoped windows have expired, rerun the provisioning command to renew the affected participants’ hybrid-signed scopes. The [Diana proof](proof/diana-e2e.json) contains the exact targets and expiry heights.

The public gateway returned HTTP 503 during poll 1. It recovered before poll 2 and served all five inputs and the threshold receipt requests. Live voting needs an input attester with the deployed Fhish identity. Settlement also needs its coprocessor and at least two committee members. The browser’s `/diana` register is read-only. The funding and key-file CLI path works independently of a browser-wallet integration.

## Local devchain

`./scripts/local.sh app` serves the voting desk and `./scripts/local.sh verify` repeats the five-voter election. The browser performs TFHE encryption, ML-DSA ballot signing and receipt unsealing locally. [Test coverage](../TESTING.md)
