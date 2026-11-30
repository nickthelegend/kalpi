# Deploying Secret Tally

Secret Tally is one contract on top of a Fhish deployment.
- **Locally:** `./scripts/local.sh app` attaches to the running Docker relayer or starts a disposable devchain and relayer. It deploys SecretTally once per chain and serves the app. The first poll is created in the browser.
- **On qorechain-diana (BLOCKED on test QOR):**
  1. Deploy Fhish (`vendor/fhish/docs/DEPLOY.md`: ML-DSA-87 keys, EVM windows, an unscoped window for deployment).
  2. Deploy `SecretTally(executor, oracle)` from the same deployer:
     `forge create packages/contracts/src/SecretTally.sol:SecretTally --constructor-args <executor> <oracle> --rpc-url https://evm-testnet.qore.host --private-key $FHISH_DEPLOYER_KEY`.
  3. Each voter needs a registered ML-DSA-87 key (QoreX does this when it opens an EVM window, or
     `qorechaind tx pqc register-key-v2`), about 0.1 QOR for fees, and an EVM window scoped to the SecretTally and
     Fhish oracle contracts.
  4. Supply the funded Diana deployment configuration and implement wallet ballot signing before enabling the browser app on Diana.

**Gap on diana, not yet built.** A ballot must be signed with the voter's *registered* ML-DSA-87 key.
- **Locally:** the app generates a key in the browser and registers it through the devchain's stand-in for
  `MsgRegisterPQCKey`.
- **On diana:** that key lives in the voter's wallet (QoreX). The app must ask the wallet to sign the ballot digest
  with ML-DSA-87 (QoreSign message signing). This wallet integration is not built.
- **Until it is:** a voter on diana signs with the key file from `qorechaind tx pqc gen-key` (the CLI path).
