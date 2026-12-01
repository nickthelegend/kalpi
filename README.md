# Kalpi

![Kalpi](docs/brand/kalpi-wordmark.webp)

**Kalpi: the ballot box nobody can peek into.** Run a poll with encrypted ballots so voters can choose before anyone sees the running totals.

*Kalpi* (קלפי) is Hebrew for ballot box. The project was called Secret Tally until 2 December 2026; contracts, transcripts and the submission film keep that earlier name where it is part of the recorded evidence.

**Live site: <https://kalpi-qorechain.vercel.app>**: the Diana poll, read from chain as you load it. Seal and sign a test ballot in your browser, **vote in the open judges' poll with your own QoreX wallet**, watch the organiser's peeks get refused live, and decode every threshold count and voter receipt from the oracle's events. [PQC audit notes](docs/AUDIT.md)

[Watch the 1:06 submission film](docs/film/kalpi.mp4) · [See the five-voter Diana election](#live-election-on-diana)

[![The live Kalpi site: the lead line on a night hero with the violet glass ballot box, over a live preview of the Diana poll](docs/shots/site-hero-1440.png)](https://kalpi-qorechain.vercel.app)

| Encrypted Apps requirement | What a voter can verify | Evidence |
|---|---|---|
| ML-KEM-1024 | Committee nodes seal their partial decryptions to the voter's ML-KEM-1024 + X25519 recipient key. | [Envelope creation](vendor/fhish/packages/node/src/kms-node.mjs) |
| Registered recipient keys | Nodes look up the voter's registered QoreSeal key before returning a ballot receipt. | [On-chain registry](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Node lookup](vendor/fhish/packages/node/src/kms-node.mjs) |
| ML-DSA key binding | The registered ML-DSA-87 key authorises the recipient key and signs the ballot. Its hash can vote once per poll. | [Registration checks](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Ballot checks](packages/contracts/src/SecretTally.sol) |
| QoreX wallet ballots | A judge connects QoreX, the page reads their registered ML-DSA-87 key with `pqcKeyStatus`, QoreX signs the ballot (QoreSign message format) and Diana checks it with `pqcVerify` in `voteSigned`. | [Contract](packages/contracts/src/SecretTally.sol) · [Wallet desk](packages/app/src/public/Wallet.jsx) · [Relayer](packages/app/api/_relay.mjs) · [Transcript](docs/proof/diana-v2.json) |
| Client-side encryption and decryption | The tab encrypts a choice with TFHE WASM. It later verifies committee signatures, opens the voter's envelopes and combines the shares. | [Ballot interface](packages/app/src/App.jsx) · [Browser crypto](vendor/fhish/packages/dashboard/src/lib/fhish.js) |

## Live election on Diana

**Five voter accounts cast five encrypted ballots. Poll 2 closed with a 1 / 4 / 0 result, and all five clients unsealed receipts matching their original choices.** The organiser’s private request returned `NotAllowed` with five ballots included. A public request returned `NotPubliclyDecryptable` at the same block, **11,078,686**. The transcript records the inputs for those read-only calls.

**Which space should the festival open next?**

| Option | Votes | Committee signers | Settlement |
|---|---:|---|---|
| The reading room | 1 | Nodes 0 + 2 | [Block 11,078,982](https://explore.qore.network/tx/0F135DB96DC463CCC8E2077243E1A5226207512B9E82F9B17CD532B1FCC685D2) |
| The riverside stage | 4 | Nodes 0 + 1 | [Block 11,079,201](https://explore.qore.network/tx/391EAD9138E5E6A89D4020FDF1BEDE06BE3576F07913B16DD4CEF2DCA49C239A) |
| The community garden | 0 | Nodes 0 + 1 | [Block 11,078,984](https://explore.qore.network/tx/61B527DCD25180E98C20718E0A202A98A6A921D1C76B1C60040F0656BDD19387) |

Kalpi runs at `0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca` on **qorechain-diana, EVM chain 9800**. Select **Testnet** in the explorer. [Contract deployment](https://explore.qore.network/tx/B2D40B595065B4BE4DA3C516B3D707C301FDFBEC5462D3540B5CDF1F021542A0) · [Poll opening](https://explore.qore.network/tx/EBDEA8D69E05BC9033399B96CF8C0BBE015FB306FBA6A0EC7BE4C2317497B5E9) · [Close and request threshold counts](https://explore.qore.network/tx/2A89477750438D75494CFDDD78E53FBD035E23DCC3927117EAA5B557E62E1082)

| Account | Signing key | Recipient key | EVM scope | QoreSeal binding | Encrypted ballot | Private receipt request |
|---|---|---|---|---|---|---|
| Organiser | [ML-DSA-87](https://explore.qore.network/tx/09A516AEEF74EE6D7C4C8ABC685EE381F5020120003E80711221D2A293C467E3) | [ML-KEM-1024](https://explore.qore.network/tx/2204D001220CB300A6AC651D91C113111B3EBEBD59C4905ED172B67710FB0331) | [Targets](https://explore.qore.network/tx/0A7B3E39379565A079EE6BA028782DC76B7F8EA078FB7BC4BDFFC5D6F5470DC7) | [Binding](https://explore.qore.network/tx/9FDCEF3CC9636C20E002607B097BBF58808E3AE7429FD93B21C842CFE497D3A7) | — | — |
| Voter1 | [ML-DSA-87](https://explore.qore.network/tx/5719B8601AB1AB47CC82EE3345642A4B10CBADB6C214072F57A8E11AAA43241F) | [ML-KEM-1024](https://explore.qore.network/tx/6951216C603CED89E67DFEA90341F67F06DFEE5FE2DF9EF181FBED305010D8C0) | [Targets](https://explore.qore.network/tx/1A27141C4F34799D33DE90187C52964DD8667F2B9B4E58DF84810CA7563530B3) | [Binding](https://explore.qore.network/tx/79704465C7846275C872D8BA7597A758A5F3F2FB86949E753D46BADBFE31667A) | [Block 11,078,670](https://explore.qore.network/tx/6B6C6C47A57635EE657290B91ABF459AE9B1DF5DD9652BF3B8ABF405E47B234F) | [Request 42](https://explore.qore.network/tx/F23921AA33E9AD05C31BF999BBC0CB0541662D078720DE1BBD4F423832F5CAA9) |
| Voter2 | [ML-DSA-87](https://explore.qore.network/tx/F03F0602C45FB86ED2F8C8E736D92EC4BD378781D393A4CC7B8CAE957487DA71) | [ML-KEM-1024](https://explore.qore.network/tx/02699E5CB6DD39B542B2CEE8AA4A194F02094DDE922BB025C397BCA437E291C4) | [Targets](https://explore.qore.network/tx/B18BF8563AFEBAA48D7300D98C118E26F5052B514F0DD55B6E5886D9A19BA001) | [Binding](https://explore.qore.network/tx/DF8F772FE18CC75E5EB1D990B1C06B692AC1F2F957B410B2E0D20E0E0FF448F3) | [Block 11,078,674](https://explore.qore.network/tx/F1862F697087C35755539EF8835C60E60F88EE123E2C9B6BF7D6F54B577A0EA9) | [Request 44](https://explore.qore.network/tx/9F24DB92779A557BF85AA18F6CA6C87FBC17193A6ACBDB1903E2BB39DB597642) |
| Voter3 | [ML-DSA-87](https://explore.qore.network/tx/DE202245B080BC2431B3012C389F572B6C4AEB92F36AB90F11C2C7781807B58F) | [ML-KEM-1024](https://explore.qore.network/tx/3CC4BCA3CD5ED6E72C8A96730024546953EA7ACCF9C3BB0588A87011FD4B9787) | [Targets](https://explore.qore.network/tx/9216E085B2F89171B096EB41CE4051E1D889C59E609235723423E23C0082C8D2) | [Binding](https://explore.qore.network/tx/AA45045417BB35683FC2B067E8DA6F4FAF8F28FEEDA0195F226E1B6BFE77DF09) | [Block 11,078,678](https://explore.qore.network/tx/F9FB53D52B3A5877CE3A59C3B7B6352BD84E482CE6CE0F9B57A2DE20AE6777B1) | [Request 45](https://explore.qore.network/tx/F2FC05BA9D6DF4F03A84C5C2860A59C68DD1985205033CEB0F4C14402FDA7FF6) |
| Voter4 | [ML-DSA-87](https://explore.qore.network/tx/D2BDBA3A2A6D40ED0E9DCAF7F3D5FDDEC0C9E238C390D9E0C3A08B832F007860) | [ML-KEM-1024](https://explore.qore.network/tx/1DFBC30C9A1165898E46E4D3C55ADD710E5B64330D07D169AAE6501387FA23CE) | [Targets](https://explore.qore.network/tx/3A29CFC79D10F4B0C1D0BF49F927EA751D0CED82C50698EB53D44C6C69911C5A) | [Binding](https://explore.qore.network/tx/4AF97E6B6513B348AF7ED03683F276631C375C4B4C2AD64ED5A4082A2C20CB4D) | [Block 11,078,682](https://explore.qore.network/tx/4266AF25CA09380E79D1DF6E268B26A4D32D3C82EE14C6AC7F8A0F57346A9A25) | [Request 46](https://explore.qore.network/tx/7FCD7386C41A4F47A75A183FA62737D891A4A4AB9CC4B19891EF5AA7C75C80C9) |
| Voter5 | [ML-DSA-87](https://explore.qore.network/tx/E5955E74B680006F388A80011A983E852C56896DAD144F3F08005D8FF766BB3F) | [ML-KEM-1024](https://explore.qore.network/tx/83614A64FF900EA09FFF6A86D50EF4EC084F34FD537275BE52D2F4396D9C56D5) | [Targets](https://explore.qore.network/tx/B99945CD4FE238D1C8127892A8BADE4C458EC853DF247A91EA05D8E164E8F997) | [Binding](https://explore.qore.network/tx/5DE7BD5079374025D24CCCA277571142716ABDBF0C1BAF19712F7BA4037ADD51) | [Block 11,078,686](https://explore.qore.network/tx/FDA61438FFE0A908C370BCEC77B0E6897FBDC19DB1623FF2F2DEA0F7A87038DB) | [Request 47](https://explore.qore.network/tx/91B01AFC1019A87D69F005B72A992F9180DFFA0BAEB71CDB6CA640E5893AAB8B) |

The private receipt links prove who requested access to each encrypted ballot. The five accounts ran on one machine. Each client verified two committee envelopes and compared the recovered choice locally. The [Diana transcript](docs/proof/diana-e2e.json) records the request, signer indices and match outcome without publishing anyone’s choice. The [manifest](deployments/diana.json) includes the Fhish addresses, constructor arguments, runtime hash and election transactions.

The Fhish deployer contributed **7.24217 test QOR** including the bank fee. Its balance was **42.573309925 QOR** immediately after funding and **39.43214205 QOR** at verification block 11,079,255. The organiser and voters paid subsequent fees from those allocations. The organiser also sent 0.10 QOR to committee node 0 for the final relay. [Relay gas transfer](https://explore.qore.network/tx/6D9C65E490E6E307A9E688E12D87BA158373FE1A2CABA7DF04C86FF1DBE61D89) Poll 1 had expired empty during a gateway outage. Poll 2 ran against the restored public service. [Funding](https://explore.qore.network/tx/0B25E8C7BDD02DA3C02275A1A7129D82D08C269B4027F22D1EB1825B8E5C5343) · [One-creation window](https://explore.qore.network/tx/6750DDB7119AD5B61C47BAC31ECA79048A1F7FB7BEE92B883E19AFDF79551897) · [Poll 1 opening](https://explore.qore.network/tx/0BA0B60493389A5A40BDBF0187F055AB0D7E9D26D439AE2EDB300FD6137ACD43)

To verify independently, run `node packages/node/src/diana/verify.mjs` with workspace dependencies installed. The [live site](https://kalpi-qorechain.vercel.app) reads the same election from Diana RPC.

## The judges' poll: vote with your own QoreX wallet

**Kalpi v2 runs at [`0x6b1ccb60ddda5d69199f08302e8ae45668432a88`](https://explore.qore.network/address/0x6b1ccb60ddda5d69199f08302e8ae45668432a88) on Diana with poll 1 open until block 11,914,275 (about 15 December 2026, inside the jury's scoring window).** Open the live site, connect QoreX in the *Vote with QoreX* section, pick an option and cast.

1. The page connects QoreX through the official [`@qorechain/qorex-rainbowkit`](https://www.npmjs.com/package/@qorechain/qorex-rainbowkit) connector and reads your native account's registered ML-DSA-87 key from the `pqcKeyStatus` precompile.
2. Your choice is encrypted in the tab (TFHE) and attested by the Diana coprocessor to the relayer.
3. QoreX signs `"Secret Tally ballot 0x<ballotDigest>"` (the v2 contract was deployed before the rename and rebuilds exactly these words) with your registered ML-DSA-87 key (`signArbitrary`, QoreSign's `qorechain-msg-v1` format); the page checks that signature against your registered key before sending anything.
4. QoreX cannot send EVM transactions yet, so a relayer ([`/api/relay`](packages/app/api/_relay.mjs), a dedicated account with its own registered key and an EVM window scoped to this contract) submits `voteSigned`. Diana checks your key (`pqcKeyStatus`) and signature (`pqcVerify`) itself, so the relayer cannot change, redirect or replay the ballot. One ballot per key.

Message signing (`signArbitrary`) is announced for QoreX but not in every build yet. The page tries it and says so plainly when your build refuses. Proof that the path works, from [`docs/proof/diana-v2.json`](docs/proof/diana-v2.json):

| Run | Ballot | Block |
|---|---|---|
| Node, a voter signing exactly as QoreX signs ([v2-ballot.mjs](packages/node/src/diana/v2-ballot.mjs)) | 1 | 11,084,341 |
| The page in a browser with the official QoreX test double [`@qorechain/qorex-wallet-mock`](https://www.npmjs.com/package/@qorechain/qorex-wallet-mock) (real QoreSign signing, a test judge whose key is registered on Diana), local relayer ([qorex-e2e.mjs](packages/app/scripts/qorex-e2e.mjs)) | 2 | 11,084,605 |
| The same against the deployed site and its Vercel relayer, a second test judge; its 375 px rerun was refused with "already voted" | 3 | 11,084,707 |

Eight Foundry tests pass, including the two for `voteSigned` (a relayer cannot swap the choice, credit another voter, reuse a raw-digest signature, replay through another relayer, move it to another poll or vote after the deadline). Every PQC call is listed in [docs/AUDIT.md](docs/AUDIT.md).

### The live site

| What you see | Where it comes from |
|---|---|
| Poll, options, ballot count, results, encrypted count handles | `election`, `labels`, `results` and `tallies` on the SecretTally contract, read at Diana's latest block |
| Signer chips and receipt hashes on each count | `receipts(request)` on the Fhish decryption oracle |
| Organiser peek attempts | `eth_call` of `requestUserDecryption` / `requestDecryption` as the organiser: at block 11,078,686 (all five ballots in, poll open) → `NotAllowed` and `NotPubliclyDecryptable`; at the latest block → `NotAllowed` |
| The voting desk | Encrypts your choice with tfhe 1.8.2 WASM under Diana's network key, gets the Diana coprocessor's ML-DSA-87 attestation (checked against the key hash pinned in the executor), signs the contract's `ballotDigest` with a fresh ML-DSA-87 key, then asks Diana via `eth_call` whether it would count. Poll 2 is closed, so Diana answers `VotingClosed`. Nothing is sent or paid. |
| Vote with QoreX | The v2 contract's `election`/`labels`, your key from `pqcKeyStatus`, the relayer's balance and EVM window from `GET /api/relay` |
| `/?receipt=<tx>` | The transaction's `DecryptionSettled` or `UserDecryptionRequested` event, decoded from Diana |

The hosted relayer only allows the Fhish site's origin, so this site reaches it same-origin under `/relayer` (a Vercel rewrite, [vercel.json](packages/app/vercel.json)). `/local` keeps the full create-vote-close-unseal flow against a local devchain.

| | 1440 px | 375 px |
|---|---|---|
| Vote with QoreX, counted on Diana | [vote](docs/shots/site-qorex-vote-1440.png) | [already voted](docs/shots/site-qorex-vote-375.png) |
| The poll | [poll](docs/shots/site-poll-1440.png) | [poll](docs/shots/site-poll-375.png) |
| Voting desk, run to Diana's answer | [desk](docs/shots/site-desk-1440.png) | [desk](docs/shots/site-desk-375.png) |
| Register and live peeks | [register](docs/shots/site-register-1440.png) | [register](docs/shots/site-register-375.png) |
| 2-of-3 reveal | [reveal](docs/shots/site-reveal-1440.png) | [reveal](docs/shots/site-reveal-375.png) |
| Voter receipts | [receipts](docs/shots/site-receipts-1440.png) | [receipts](docs/shots/site-receipts-375.png) |
| Verify panel | [verify](docs/shots/site-verify-1440.png) | [verify](docs/shots/site-verify-375.png) |
| Decoded oracle receipt | [receipt](docs/shots/site-oracle-receipt-1440.png) | [receipt](docs/shots/site-oracle-receipt-375.png) |
| Whole page | [home](docs/shots/site-home-1440.png) | [home](docs/shots/site-home-375.png) |
| Docs | [docs](docs/shots/site-docs-1440.png) | [docs](docs/shots/site-docs-375.png) |

The site uses the design system of Seter, Nick's NEAR build (Urbanist + Space Mono, porcelain app with one night hero, violet accent, brass gold for revealed counts). [Submission film](docs/film/kalpi.mp4) · [Film review](docs/film/REVIEW.md)

## Verify the local election in 5 minutes

With the ballot desk running, open the illustrated guides at [How it works](http://localhost:5191/docs/how-it-works), [Verify in 5 minutes](http://localhost:5191/docs/verify), [Threat model](http://localhost:5191/docs/threat-model) and [API reference](http://localhost:5191/docs/api). To review the checked-in evidence directly:

1. Open the [election transcript](docs/proof/local-e2e.json). Find five ciphertext sizes, the organiser's refused peek and the refused second vote.
2. Follow the three settlement receipts. Check the signer indices, receipt hashes and final counts of **2 / 2 / 1**. Compare each voter's unsealed choice with the ballot they cast.
3. On a prepared machine, run `./scripts/local.sh verify` to repeat the election, or `./scripts/local.sh app` to open a fresh ballot desk at <http://localhost:5191>. [Local setup](#run-it) · [Testing](TESTING.md)

![Kalpi cover showing a folded ballot and a green ballot box](docs/shots/featured-16x9.png)

[375 px ballot](docs/shots/ballot-375.png) · [1440 px threshold reveal and voter receipt](docs/shots/reveal-1440.png) · [Film and shot guide](docs/FILM.md)

Built on [Fhish](vendor/fhish) for QoreChain's *Build Before Q-Day*, Encrypted Apps track. The interactive voting demo uses the local devchain. The public register reads Diana. The Diana election runner signs with the fresh accounts’ registered keys. [Deployment notes](docs/DEPLOY.md)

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

## The local run ([docs/proof/local-e2e.json](docs/proof/local-e2e.json))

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

Requires Node 22+, pnpm, Foundry, a running Docker engine and the locally built `fhish-relayer:local` image. Initialise the pinned submodule and install workspace dependencies.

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
  Fhish credits the Fhish core (github.com/nickthelegend/kakushi/tree/main/fhe) and Zama's tfhe-rs.
- **3D art** generated with ChatGPT ([art kit](docs/ART-3D.md)).
- **QoreChain kits:** `@qorechain/pqc`, `@qorechain/qoreseal`. **Zama tfhe / node-tfhe** WASM, **viem**,
  **Foundry**, **React**, **Vite**.

Everything in `packages/` is new work from this fest.

## License

MIT, Copyright (c) 2026 Nivesh Gajengi.
