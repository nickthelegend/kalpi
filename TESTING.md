# Kalpi testing

The December 2 local-time run passed all 14 Kalpi Foundry tests, both five-voter devchain scenarios, the local browser flow and both public Diana verifiers. The checked-in run summary records the suite totals, browser assertions and chain evidence. [Verification results](docs/proof/verification.json)

## Reproduce

From a checkout with its pinned submodules initialized, install the workspace dependencies. The local launcher expects a running Docker engine and an existing `fhish-relayer:local` image.

```sh
pnpm install --frozen-lockfile
./scripts/local.sh verify
node packages/node/src/diana/verify-winner.mjs --check-build
node packages/node/src/diana/verify.mjs
```

For the browser suite, run `./scripts/local.sh app`, then `python3 scripts/browser-check.py` with Python Playwright and Chrome installed. `KALPI_SITE` selects the local server and `KALPI_SHOTS` selects the screenshot directory. For Foundry alone, run `../../scripts/heavy.sh forge test` in `packages/contracts`. The public winner verifier also runs without Foundry artifacts when called without `--check-build`. [Launcher](scripts/local.sh) · [Browser suite](scripts/browser-check.py) · [Winner verifier](packages/node/src/diana/verify-winner.mjs)

## Results and scope

| Check | Observed result | Evidence |
|---|---|---|
| Kalpi Foundry | 14 passed, zero failed or skipped. Includes a tie between nonzero indices, one voter choosing the last option, unanimity, zero turnout, the mined-refusal event, legacy signing bytes and both ballot submission paths. | [Tests](packages/contracts/test/KalpiPoll.t.sol) · [ML-DSA FFI](packages/contracts/test/ffi/pqc.mjs) |
| Foundry computation boundary | The harness interprets the executor’s emitted operations on known test choices. It verifies that exactly the requested winner handle became public and fulfills it through the signed quorum path. | [Circuit evaluation and quorum tests](packages/contracts/test/KalpiPoll.t.sol) |
| TFHE devchain, winner only | Five ballots, one logged public refusal, exactly one close request, winning index 1 after a tie, quorum receipt and an empty public counts array. All three count handles stayed sealed after settlement. | [Transcript](docs/proof/local-winner.json) · [Runner](packages/node/src/e2e.mjs) |
| TFHE devchain, full counts | Five ballots, 2 / 2 / 1, three signer receipts and five independently matched receipt opens by the voter clients. The two early decryption simulations and a duplicate vote returned the expected errors. | [Transcript](docs/proof/local-e2e.json) |
| Production build and local browser | Vite built an isolated copy of the UI. Chrome created a fresh poll and cast two browser-encrypted ballots. The organiser’s simulated peek failed. The browser revealed 1 / 0 / 1, displayed three threshold receipts and opened both voters’ original choices. The runner checked layouts at 375 and 1440 px. | [Browser assertions](scripts/browser-check.py) · [Recorded results](docs/proof/verification.json) |
| Diana winner-only replay | Five distinct key hashes, one mined refusal, one public grant, one request, signers 0 and 2, option 0, three sealed count handles. The local compiler’s creation bytes and constructor arguments matched the mined deployment input exactly. | [Verifier](packages/node/src/diana/verify-winner.mjs) · [Proof](docs/proof/diana-winner.json) · [Settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) |
| Diana full-count replay | The verifier matched all 44 recorded transactions, account bindings, five included ballots, three threshold counts and five private requests. The client transcript reports the private receipt comparisons. | [Verifier](packages/node/src/diana/verify.mjs) · [Proof](docs/proof/diana-e2e.json) |
| Hosted winner display | At 375 and 1440 px the site showed Book exchange, signer nodes 0 and 2, three sealed options and one recorded refusal. | [375 px](docs/shots/site-reveal-winner-375.png) · [1440 px](docs/shots/site-reveal-winner-1440.png) · [Counter](docs/shots/site-register-1440.png) |
| Diana QoreX-format flow | The concurrent UI run recorded a fourth ballot at block 11,103,865 using the official test-wallet profile and a fresh browser input proof. The repeat was refused. All four recorded transaction hashes were checked against Diana’s BallotCast events. | [Browser harness](packages/app/scripts/qorex-e2e.mjs) · [Wallet transcript](docs/proof/diana-v2.json) · [Chain checks](docs/proof/verification.json) |
| Pinned Fhish suites | 35 Foundry, 7 Rust engine, 4 devchain, 3 Node client/engine and 1 MCP checks passed. The devchain suite also verified a signature against Diana’s live precompile. | [Suite results](docs/proof/verification.json) · [Contracts](vendor/fhish/packages/contracts/test/) · [Rust](vendor/fhish/packages/engine/tests/) · [Devchain](vendor/fhish/packages/devchain/test/) · [Node](vendor/fhish/packages/node/test/) · [MCP](vendor/fhish/packages/mcp/test/) |

Docker was unavailable for this verification run. The devchain and browser checks used a fresh local Fhish ceremony, the pinned devchain and coprocessor, three committee nodes and the native engine rebuilt from the pinned Rust source. The published Diana checks used the hosted gateway and its actual committee. [Fhish service entry points](vendor/fhish/packages/node/src/e2e.mjs) · [Engine](vendor/fhish/packages/engine/) · [Diana operator](packages/node/src/diana/winner.mjs)
