# Kalpi

![Kalpi](docs/brand/kalpi-wordmark.webp)

Run an encrypted poll and publish only the winning option. Voters can see how many ballots arrived. The organiser chooses what to reveal when creating the poll.

[Open Kalpi](https://kalpi-qorechain.vercel.app) · [Watch the full-count election film](docs/film/kalpi.mp4) · [Verify the winner on Diana](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D)

## Live winner-only election on Diana

**Book exchange won** “Which reading programme should open first?” Five registered test accounts cast ballots. At block **11,103,830**, Fhish committee nodes **0 and 2** settled **option 0**. The oracle received one public decryption request. All three option-count handles remain sealed. [Winner receipt](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) · [Read-only verifier](packages/node/src/diana/verify-winner.mjs)

| Stage | Diana evidence |
|---|---|
| Deploy KalpiPoll at `0x4b017ff36b2cb40e268819aa2a1b4c5735877f63` | [Contract creation](https://explore.qore.network/tx/A8822A7DDEBCAEC6EE43DD346CB3C6994BCDC23D9DE36735845E19067032E553) · [Explorer address](https://explore.qore.network/address/0x4b017ff36b2cb40e268819aa2a1b4c5735877f63) |
| Open winner-only poll 1 | [Opening and labels](https://explore.qore.network/tx/5E45D6BB167BCDB7F54547F57F0AD1877A7D9B1482B5DBF05526A1A69CB14087) |
| Include five separately signed ballots | [Ballot 1](https://explore.qore.network/tx/BD3798E9D1B05D79975712259D878E3EAF11C2D813CCC0722B47DCA42A553F86) · [Ballot 2](https://explore.qore.network/tx/9A8CED0923923F77FEAB2426F38BEDF33D9A590E97AF7CEAD318B5E9ED1CA7EA) · [Ballot 3](https://explore.qore.network/tx/C3BE24E38344B7F3BC46E317E09749872B64CD935CE97236850C9DC79E7CB5CA) · [Ballot 4](https://explore.qore.network/tx/73D8EF59EEBB2CD3EFA9FF65C2DE5B0D031F0CFCAAAA1756CF65818D643C2507) · [Ballot 5](https://explore.qore.network/tx/0EEFA68F2B2C92AEAD6D8BC5E1A2C69A826A353BF68625D1E3FE202BF29952B4) |
| Record the organiser’s refused request for a running count | [PeekRefused at block 11,103,546](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231) |
| Close after the block deadline and request the encrypted winning index | [Oracle request 23](https://explore.qore.network/tx/4426F5C923B9CAF2144A4278A47BA8DE33B327066B71ED34D036ECFB65B9E9ED) |
| Confirm the winner without releasing a count or margin | [Threshold settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) · [Public transcript](docs/proof/diana-winner.json) |
| Fund and settle within 3 test QOR | [Sponsor debit of 1.471125 QOR](https://explore.qore.network/tx/B8D9C42F7E53CEA8F17F7958B935F868B56150CB5EEA73B25EA40D7D6E378708) · [Worker gas transfers](https://explore.qore.network/tx/2EDAF4F74F52C4A3DDF37D3FF8F1AA47C2F13FAA2F0B081F77FA18CB14482D03) |

The sponsor transferred 1.45 QOR to the organiser and paid a 0.021125 QOR bank fee. Operator transaction fees including that fee were 1.2850072125 QOR. The organiser also transferred 0.308682 QOR to the coprocessor and a committee worker for relay gas. The organiser used 0.1225642125 QOR of its previous Fhish-funded balance alongside the new allocation. [Accounting and explorer receipts](docs/proof/diana-winner.json) · [Earlier funding](docs/proof/diana-e2e.json)

## Claims and evidence

| Claim | Scope and evidence |
|---|---|
| Polls support 2–8 options and two disclosure modes. | The creation entry point fixes the mode. Anyone can close at or after the deadline. [Contract](packages/contracts/src/KalpiPoll.sol) · [Boundary tests](packages/contracts/test/KalpiPoll.t.sol) |
| Choices are encrypted on the client. | The local runner uses TFHE WASM. The Diana winner runner uses the hosted Fhish client’s domain-bound input proof under the pinned public key and CRS. The executor checks the coprocessor’s ML-DSA-87 input attestation. [Local encryption](packages/node/src/e2e.mjs) · [Diana encryption](packages/node/src/diana/winner.mjs) · [Executor](vendor/fhish/packages/contracts/src/FhishExecutor.sol) |
| One registered ML-DSA-87 key can cast one ballot per poll. | The signature covers the chain, contract, poll, encrypted handle and voter. The nullifier is the public key hash. An individual can control multiple keys. [Call-site audit and tests](docs/AUDIT.md) |
| An in-range encrypted choice increases exactly one tally. | The poll adds an encrypted 0 or 1 for each option using equality and selection. Out-of-range choices count toward turnout only. [Counting loop](packages/contracts/src/KalpiPoll.sol) · [Executor operation tests](packages/contracts/test/KalpiPoll.t.sol) |
| Winner-only close computes the argmax with encrypted comparisons, maximum and selection. | Equal counts keep the lower option index. Zero turnout yields index 0. Only the final index handle receives a public grant. The result array stays empty. [Implementation](packages/contracts/src/KalpiPoll.sol) · [Tie, single-voter, unanimous and empty tests](packages/contracts/test/KalpiPoll.t.sol) · [Diana grant and receipt replay](packages/node/src/diana/verify-winner.mjs) |
| A winner or a full count requires threshold settlement. | The oracle verifies a final batch inclusion proof and a quorum signature binding request, handle, ciphertext digest and plaintext. This relies on the dealer, committee and dispute assumptions. [Oracle](vendor/fhish/packages/contracts/src/FhishDecryptionOracle.sol) · [Committee](vendor/fhish/packages/contracts/src/FhishCommittee.sol) · [Threat model](docs/THREAT_MODEL.md) |
| The public counter measures recorded refusals. | Each mined `requestRunningCount` checks the oracle’s exact denial for the current option handle and emits `PeekRefused`. Directly reverted transactions and read-only simulations leave no events. Repeated requests by one address each count. [Event producer](packages/contracts/src/KalpiPoll.sol) · [SDK index](packages/sdk/src/index.mjs) · [Mined refusal](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231) |
| Participants can open their own ballot receipts. | The seal registry binds a recipient key. Nodes seal signed partial decryptions to ML-KEM-1024 + X25519. A public request proves the request occurred. Matching a private choice is a client observation. [Registry](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Node](vendor/fhish/packages/node/src/kms-node.mjs) · [Five recorded matches](docs/proof/diana-e2e.json) |
| The earlier full-count Diana poll returned 1 / 4 / 0. | Five accounts on one operator’s machine voted. The organiser and public requests in that transcript were simulated at a recorded block. Three separate oracle receipts published the totals. [Original manifest and explorer links](deployments/diana.json) · [Transcript](docs/proof/diana-e2e.json) · [Verifier](packages/node/src/diana/verify.mjs) |
| The QoreX message-signing path accepts relayed wallet-format ballots. | Diana v2 poll 1 has deadline block 11,914,275. Its records distinguish the operator CLI, browser test-wallet signatures and relayer transactions. Installed extension support depends on the wallet build. [Wallet harness](packages/app/scripts/qorex-e2e.mjs) · [Recorded ballots](docs/proof/diana-v2.json) |
| External observers can verify public outcomes and participation. | Voter addresses, turnout, handles and timing are public. Two colluding committee members could decrypt private values. Receipts can be shown to others. [Threat model with evidence for each limit](docs/THREAT_MODEL.md) |
| The Foundry suite checks real ML-DSA signatures through FFI. | The tests interpret emitted symbolic gates on known choices. All 14 Kalpi tests passed. The separate devchain runs exercise TFHE evaluation and committee settlement. [Suite outcomes](docs/proof/verification.json) [Foundry suite](packages/contracts/test/KalpiPoll.t.sol) · [FFI adapter](packages/contracts/test/ffi/pqc.mjs) · [Full-count transcript](docs/proof/local-e2e.json) · [Winner transcript](docs/proof/local-winner.json) |
| The film shows a full-count Diana run and a separate local browser election. | The shot list attributes each scene. The exported 66-second film retains the branding at recording time. [Shot-by-shot evidence](docs/FILM.md) · [Export properties and hash](docs/film/REVIEW.md) |
| Kalpi uses Fhish’s executor, settlement, oracle and committee. | The pinned submodule provides the FHE protocol. Kalpi supplies the voting contract, client integration and poll runs. The repo is MIT licensed. [Submodule](.gitmodules) · [Poll](packages/contracts/src/KalpiPoll.sol) · [License](LICENSE) |
| The interface, artwork and submission materials are inspectable. | The artwork inventory links its source assets. Deployment notes link each network claim, and the test report distinguishes current checks from recorded runs. [Art inventory](docs/ART-3D.md) · [Deployment evidence](docs/DEPLOY.md) · [Testing](TESTING.md) · [AI use](AI_USAGE.md) |

## Use the SDK

Pass a viem wallet client to submit a transaction and a public client for reads. A winner read returns `winner: null` before settlement. Supply the poll creation block for a lifetime refusal count, or an inclusive range for incremental indexing. [SDK source](packages/sdk/src/index.mjs)

```js
import { parseEventLogs } from "viem";
import { createWinnerOnlyPoll, peekAttemptsRefused, pollAbi, readWinner } from "@kalpi/sdk";

const hash = await wallet.writeContract(
  createWinnerOnlyPoll(address, "Where should we meet?", ["Library", "Garden"], 120n)
);
const receipt = await client.waitForTransactionReceipt({ hash });
const [opened] = parseEventLogs({ abi: pollAbi, eventName: "ElectionCreated", logs: receipt.logs });
const id = opened.args.id;
const result = await readWinner(client, address, id);
const refusals = await peekAttemptsRefused(client, { address, id, fromBlock: receipt.blockNumber });
```

## Run and verify

From a checkout with the pinned submodules initialized, install dependencies with `pnpm install --frozen-lockfile`. The local launcher uses Foundry, a running Docker engine and the prebuilt `fhish-relayer:local` image. The public Diana verifiers use read-only RPC and REST. [Launcher](scripts/local.sh) · [Deployment guide](docs/DEPLOY.md)

```sh
./scripts/local.sh verify
node packages/node/src/diana/verify-winner.mjs
node packages/node/src/diana/verify.mjs
```

Run `./scripts/local.sh app` and open `http://127.0.0.1:5191/local` for the local voting desk. The historical contracts keep their signing formats. The deprecated Solidity alias preserves those bytes for existing clients. [App entry points](packages/app/src/main.jsx) · [Compatibility alias](packages/contracts/src/SecretTally.sol)
