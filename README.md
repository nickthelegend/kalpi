# Kalpi

![Kalpi](docs/brand/kalpi-wordmark.webp)

Run an encrypted poll and publish only the winning option. Voters can see how many ballots arrived. The organiser chooses what to reveal when creating the poll.

**[Watch the 2:56 demo film](https://drive.google.com/file/d/1Y8YeN7aAIN7lAFGsjfjqyi7Z_Ypj-XWG/view)** · [Open Kalpi](https://kalpi-qorechain.vercel.app) · [Verify the winner on Diana](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) · [QoreChain addresses](#qorechain-addresses)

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
| The 2:56 film shows the live site, a sealed test ballot, both Diana elections, the refused peeks, private receipts and a live verifier run. | The test ballot is checked with `eth_call` and nothing is sent: Diana answers `VotingClosed`. The winner-only panel was recorded from a local build of commit 88149a2 that reads live Diana RPC, because the hosted panel then hit Diana's 10,000-block log limit. Commit 5cdd021 bounds that query in source. Waits play sped up behind a visible chip, and the verifier output is shown verbatim. [Shot-by-shot evidence](docs/FILM.md) · [Export properties and hash](docs/film/REVIEW.md) · [Public copy](https://drive.google.com/file/d/1Y8YeN7aAIN7lAFGsjfjqyi7Z_Ypj-XWG/view) |
| Kalpi uses Fhish’s executor, settlement, oracle and committee. | The pinned submodule provides the FHE protocol. Kalpi supplies the voting contract, client integration and poll runs. The repo is MIT licensed. [Submodule](.gitmodules) · [Poll](packages/contracts/src/KalpiPoll.sol) · [License](LICENSE) |
| The interface, artwork and submission materials are inspectable. | The artwork inventory links its source assets. Deployment notes link each network claim, and the test report distinguishes current checks from recorded runs. [Art inventory](docs/ART-3D.md) · [Deployment evidence](docs/DEPLOY.md) · [Testing](TESTING.md) · [AI use](AI_USAGE.md) |

## QoreChain addresses

Every Diana contract and account Kalpi uses, including the shared Fhish contracts and operators. The EVM address and the qor1 address are two encodings of the same 20 bytes (bech32, prefix `qor`). [Deployment manifest](deployments/diana.json) · [Winner-only transcript](docs/proof/diana-winner.json) · [Full-count transcript](docs/proof/diana-e2e.json) · [QoreX wallet transcript](docs/proof/diana-v2.json)

| Role | Contract or account | EVM address (0x) | Native address (qor1) |
|---|---|---|---|
| Kalpi contract | KalpiPoll: winner-only poll 1 (Book exchange) | `0x4b017ff36b2cb40e268819aa2a1b4c5735877f63` | [`qor1fvqhlumt9j6quf5grx4z5x6v2u6cwlmrw33dez`](https://explore.qore.network/address/qor1fvqhlumt9j6quf5grx4z5x6v2u6cwlmrw33dez) |
| Kalpi contract | SecretTally (original Kalpi poll contract): full-count poll 2 (1 / 4 / 0) | `0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca` | [`qor1d6xh4uys49u6p28alnxw9wt22gcu09w2lefk35`](https://explore.qore.network/address/qor1d6xh4uys49u6p28alnxw9wt22gcu09w2lefk35) |
| Kalpi contract | QoreX-compatible poll contract: judges' poll 1 | `0x6b1ccb60ddda5d69199f08302e8ae45668432a88` | [`qor1dvwvkcxamfwkjxvlpqczazhy2e5yx25g2wx24e`](https://explore.qore.network/address/qor1dvwvkcxamfwkjxvlpqczazhy2e5yx25g2wx24e) |
| Fhish contract (shared) | FhishExecutor | `0x837f8277c539211ab45316381c61dc2f372a4b76` | [`qor1sdlcya798ys34dznzcupccwu9umj5jmkllqz4n`](https://explore.qore.network/address/qor1sdlcya798ys34dznzcupccwu9umj5jmkllqz4n) |
| Fhish contract (shared) | FhishDecryptionOracle | `0x02e87d3209d935260d02701a1f1809ae9c0dfae5` | [`qor1qt586vsfmy6jvrgzwqdp7xqf46wqm7h9ta6867`](https://explore.qore.network/address/qor1qt586vsfmy6jvrgzwqdp7xqf46wqm7h9ta6867) |
| Fhish contract (shared) | FhishCommittee | `0x9e14ce235494f7c313265bc889d5f3719f4455b8` | [`qor1nc2vug65jnmuxyext0ygn40nwx05g4dch300qd`](https://explore.qore.network/address/qor1nc2vug65jnmuxyext0ygn40nwx05g4dch300qd) |
| Fhish contract (shared) | FhishSettlement | `0xc0f79c4479cc3926334d4a836080e1daade2f1aa` | [`qor1crmec3reesujvv6df2pkpq8pm2k79ud2dv3htf`](https://explore.qore.network/address/qor1crmec3reesujvv6df2pkpq8pm2k79ud2dv3htf) |
| Fhish contract (shared) | SealKeyRegistry | `0xf158e1dae24bc4102e168c3c460d86b3db00790b` | [`qor179vwrkhzf0zpqtsk3s7yvrvxk0dsq7gtxr06cu`](https://explore.qore.network/address/qor179vwrkhzf0zpqtsk3s7yvrvxk0dsq7gtxr06cu) |
| Account | Organiser (deploys, opens and closes polls; relayed the winner-only poll's five voter-signed ballots) | `0xB0b16D97D7b930711D23F6fA2D9A03e44CbC0343` | [`qor1kzckm97hhyc8z8fr7mazmxsru3xtcq6rqhsnap`](https://explore.qore.network/address/qor1kzckm97hhyc8z8fr7mazmxsru3xtcq6rqhsnap) |
| Account | Voter 1 (test account; ML-DSA-87 key registered) | `0x288f3bF6153bd6F936bC497B14a6CF29c7e1f4c0` | [`qor19z8nhas480t0jd4uf9a3ffk098r7raxqfzfdua`](https://explore.qore.network/address/qor19z8nhas480t0jd4uf9a3ffk098r7raxqfzfdua) |
| Account | Voter 2 (test account; ML-DSA-87 key registered) | `0xf58e05B40E38f06c84cB36Dbd1113107885b587b` | [`qor17k8qtdqw8rcxepxtxmdazyf3q7y9kkrm6d3vsv`](https://explore.qore.network/address/qor17k8qtdqw8rcxepxtxmdazyf3q7y9kkrm6d3vsv) |
| Account | Voter 3 (test account; ML-DSA-87 key registered) | `0x1abe40AC56267D169fb9651e1117660A65633d08` | [`qor1r2lyptzkye73d8aev50pz9mxpfjkx0ggq3nw0a`](https://explore.qore.network/address/qor1r2lyptzkye73d8aev50pz9mxpfjkx0ggq3nw0a) |
| Account | Voter 4 (test account; ML-DSA-87 key registered) | `0x05CE374701929427Ff7eAe76ffe803a82CbEC93b` | [`qor1qh8rw3cpj22z0lm74em0l6qr4qktajfmc8fswm`](https://explore.qore.network/address/qor1qh8rw3cpj22z0lm74em0l6qr4qktajfmc8fswm) |
| Account | Voter 5 (test account; ML-DSA-87 key registered) | `0x994234837b86F17155BF3de38e394C577dCFF0Be` | [`qor1n9prfqmmsmchz4dl8h3cuw2v2a7ulu97fa68jt`](https://explore.qore.network/address/qor1n9prfqmmsmchz4dl8h3cuw2v2a7ulu97fa68jt) |
| Account | Relayer (submits QoreX wallet-signed ballots) | `0x3cE6f34e0380Ff2E9B867BBFcd5B7e7ACa4Ad3a5` | [`qor18nn0xnsrsrljaxux0wlu6km70t9y45a9uhf7d2`](https://explore.qore.network/address/qor18nn0xnsrsrljaxux0wlu6km70t9y45a9uhf7d2) |
| Account | Test judge wallet 0 (QoreX test profile) | `0x025CD10dBD294EC337EF7EC38da26CfFd339C670` | [`qor1qfwdzrda998vxdl00mpcmgnvllfnn3nszjsl2u`](https://explore.qore.network/address/qor1qfwdzrda998vxdl00mpcmgnvllfnn3nszjsl2u) |
| Account | Test judge wallet 1 (QoreX test profile) | `0x2E346136864bb45409d217c3fD607eeE910E7a79` | [`qor19c6xzd5xfw69gzwjzlpl6cr7a6gsu7nexdy0es`](https://explore.qore.network/address/qor19c6xzd5xfw69gzwjzlpl6cr7a6gsu7nexdy0es) |
| Account | Test judge wallet 2 (QoreX test profile) | `0x6f1d51CaAa66292D0A272065B2020324283755A7` | [`qor1duw4rj42vc5j6z38ypjmyqsrys5rw4d8cdpcuq`](https://explore.qore.network/address/qor1duw4rj42vc5j6z38ypjmyqsrys5rw4d8cdpcuq) |
| Account | Sponsor (Fhish deployer; funded the winner-only run) | `0x3Bbd1B4B1E0A867893B01720718Ac02cd65C1eFE` | [`qor18w73kjc7p2r83yaszus8rzkq9nt9c8h7q8u5qz`](https://explore.qore.network/address/qor18w73kjc7p2r83yaszus8rzkq9nt9c8h7q8u5qz) |
| Fhish account (shared) | Fhish coprocessor | `0xE4684B2B81e73C4505f0375F10b6a514E9FDf699` | [`qor1u35yk2upuu7y2p0sxa03pd49zn5lma5ey79ynk`](https://explore.qore.network/address/qor1u35yk2upuu7y2p0sxa03pd49zn5lma5ey79ynk) |
| Fhish account (shared) | Fhish committee node 0 | `0x24658EE3521371945B11B8eFa8e49e1D9bC49736` | [`qor1y3jcac6jzdcegkc3hrh63ey7rkduf9ek036umd`](https://explore.qore.network/address/qor1y3jcac6jzdcegkc3hrh63ey7rkduf9ek036umd) |
| Fhish account (shared) | Fhish committee node 1 | `0x2Aa108e51a850D8d51C002d5f8FF4980fB9b37C1` | [`qor192ss3eg6s5xc65wqqt2l3l6fsraekd7pqxlefy`](https://explore.qore.network/address/qor192ss3eg6s5xc65wqqt2l3l6fsraekd7pqxlefy) |
| Fhish account (shared) | Fhish committee node 2 | `0x88b794Dafbb6F97b5090305fbD71EC06297a11aF` | [`qor13zmefkhmkmuhk5ysxp0m6u0vqc5h5yd0u5k2e5`](https://explore.qore.network/address/qor13zmefkhmkmuhk5ysxp0m6u0vqc5h5yd0u5k2e5) |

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
