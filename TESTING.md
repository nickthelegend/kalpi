# Testing

No test mocks a chain, a key or a cipher. The contract tests verify real ML-DSA-87 signatures through Fhish's FFI
harness (the official `@qorechain/pqc`, standing in at `0x…0a01` because forge's EVM has no QoreChain precompile).
The end-to-end run uses real tfhe-rs, real ML-DSA-87 and real ML-KEM-1024.

| Suite | Tests | Command | What it covers |
|---|---|---|---|
| Contracts (Foundry) | **6** | `cd packages/contracts && forge test` | Running counts unreadable by the organiser or anyone, then revealed by 2-of-3 decryption with on-chain labels and results; one ballot per registered ML-DSA-87 key (double vote, someone else's key, a signature over another ballot, no registered key); each voter alone may read their ballot; the voting window (vote after close, close before end, close twice); options bounded and only the oracle writes counts; one input plus eq, select and add per option for each ballot |
| End to end | 1 election | `node packages/node/src/e2e.mjs` | Below |
| In the browser | by hand | `node packages/node/src/serve.mjs` + the app | Below |

Fhish's own suites (49 automated tests plus a live chain test) cover the engine, the relayer and the contracts this
runs on: see `vendor/fhish/TESTING.md`.

## End to end ([docs/proof/local-e2e.json](docs/proof/local-e2e.json))

13.3 s: 98 blocks, 36 transactions, 22 on-chain `pqcVerify` calls (all true), 5 registered post-quantum keys.

| Step | Checked result |
|---|---|
| Fhish and SecretTally deploy; the relayer (coprocessor + 3 nodes) starts | SecretTally 1.54 M gas |
| 5 fresh accounts each register an ML-DSA-87 key and bind a QoreSeal key to it | registered |
| Election: 3 options, 60 blocks | 0.89 M gas |
| 5 ballots (choices 0, 1, 0, 2, 1): tfhe WASM, 16,883 bytes, 0–6 ms each; ML-DSA-87 signed | 1.34–1.35 M gas each |
| The organiser asks to decrypt a running count | `NotAllowed` |
| Anyone asks for a public decryption of a running count | `NotPubliclyDecryptable` |
| The first voter's key votes again | `AlreadyVoted` |
| Close; the committee decrypts the three counts | **[2, 2, 1]**, each settled by 2 node signatures over a settlement-proven digest |
| Every voter unseals their own ballot (ML-KEM-1024) | 0, 1, 0, 2, 1: exactly what each cast |

## In the browser (Nov 30, local stack)

- **Alice:** voted "Scoped EVM windows by default". The tab registered her browser ML-DSA-87 key, bound a QoreSeal
  key, encrypted the choice with tfhe WASM (16,883 bytes), signed it with ML-DSA-87, and it was counted in block 14.
- **Bob:** voted "ML-KEM wallet recovery". His *Try to peek* was refused on chain with `NotAllowed`.
- **Close & count:** the final result was 1 / 1 / 0.
- **Bob's *Unseal my ballot*:** two nodes' sealed partials, both ML-DSA-87 signatures verified, combined in the tab:
  "ML-KEM wallet recovery".
- **Layout:** no horizontal overflow at 375 px. Screenshots are in docs/proof/screens.

## Not tested here

- The live testnet deploy (BLOCKED on test QOR).
- An automated browser test runner (the browser check above was driven by hand).
