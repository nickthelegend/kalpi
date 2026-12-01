# Secret Tally

**Run a poll with encrypted ballots so voters can choose before anyone sees the running totals.**

| Encrypted Apps requirement | What a voter can verify | Evidence |
|---|---|---|
| ML-KEM-1024 | Committee nodes seal their partial decryptions to the voter's ML-KEM-1024 + X25519 recipient key. | [Envelope creation](vendor/fhish/packages/node/src/kms-node.mjs) |
| Registered recipient keys | Nodes look up the voter's registered QoreSeal key before returning a ballot receipt. | [On-chain registry](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Node lookup](vendor/fhish/packages/node/src/kms-node.mjs) |
| ML-DSA key binding | The registered ML-DSA-87 key authorises the recipient key and signs the ballot. Its hash can vote once per poll. | [Registration checks](vendor/fhish/packages/contracts/src/SealKeyRegistry.sol) · [Ballot checks](packages/contracts/src/SecretTally.sol) |
| Client-side encryption and decryption | The tab encrypts a choice with TFHE WASM. It later verifies committee signatures, opens the voter's envelopes and combines the shares. | [Ballot interface](packages/app/src/App.jsx) · [Browser crypto](vendor/fhish/packages/dashboard/src/lib/fhish.js) |

## Diana testnet

Secret Tally is deployed at `0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca` on **qorechain-diana, EVM chain 9800**. Poll 1 asks “Which space should the festival open next?” The organiser and five voter accounts each have a proven ML-DSA-87 key, a native ML-KEM-1024 registration and a matching QoreSeal binding. Select **Testnet** in the explorer.

| On-chain action | Receipt |
|---|---|
| Fund six new accounts | [Hybrid bank transaction](https://explore.qore.network/tx/0B25E8C7BDD02DA3C02275A1A7129D82D08C269B4027F22D1EB1825B8E5C5343) |
| Authorise one contract creation | [Organiser window](https://explore.qore.network/tx/6750DDB7119AD5B61C47BAC31ECA79048A1F7FB7BEE92B883E19AFDF79551897) |
| Deploy Secret Tally against the Fhish executor and oracle | [Block 11,076,178](https://explore.qore.network/tx/B2D40B595065B4BE4DA3C516B3D707C301FDFBEC5462D3540B5CDF1F021542A0) |
| Open poll 1 | [Block 11,076,330](https://explore.qore.network/tx/0BA0B60493389A5A40BDBF0187F055AB0D7E9D26D439AE2EDB300FD6137ACD43) |

| Account | Proven signing key | Native recipient key | Scoped EVM window | Seal registry binding |
|---|---|---|---|---|
| Organiser | [ML-DSA-87](https://explore.qore.network/tx/09A516AEEF74EE6D7C4C8ABC685EE381F5020120003E80711221D2A293C467E3) | [ML-KEM-1024](https://explore.qore.network/tx/2204D001220CB300A6AC651D91C113111B3EBEBD59C4905ED172B67710FB0331) | [Targets](https://explore.qore.network/tx/0A7B3E39379565A079EE6BA028782DC76B7F8EA078FB7BC4BDFFC5D6F5470DC7) | [Binding](https://explore.qore.network/tx/9FDCEF3CC9636C20E002607B097BBF58808E3AE7429FD93B21C842CFE497D3A7) |
| Voter1 | [ML-DSA-87](https://explore.qore.network/tx/5719B8601AB1AB47CC82EE3345642A4B10CBADB6C214072F57A8E11AAA43241F) | [ML-KEM-1024](https://explore.qore.network/tx/6951216C603CED89E67DFEA90341F67F06DFEE5FE2DF9EF181FBED305010D8C0) | [Targets](https://explore.qore.network/tx/1A27141C4F34799D33DE90187C52964DD8667F2B9B4E58DF84810CA7563530B3) | [Binding](https://explore.qore.network/tx/79704465C7846275C872D8BA7597A758A5F3F2FB86949E753D46BADBFE31667A) |
| Voter2 | [ML-DSA-87](https://explore.qore.network/tx/F03F0602C45FB86ED2F8C8E736D92EC4BD378781D393A4CC7B8CAE957487DA71) | [ML-KEM-1024](https://explore.qore.network/tx/02699E5CB6DD39B542B2CEE8AA4A194F02094DDE922BB025C397BCA437E291C4) | [Targets](https://explore.qore.network/tx/B18BF8563AFEBAA48D7300D98C118E26F5052B514F0DD55B6E5886D9A19BA001) | [Binding](https://explore.qore.network/tx/DF8F772FE18CC75E5EB1D990B1C06B692AC1F2F957B410B2E0D20E0E0FF448F3) |
| Voter3 | [ML-DSA-87](https://explore.qore.network/tx/DE202245B080BC2431B3012C389F572B6C4AEB92F36AB90F11C2C7781807B58F) | [ML-KEM-1024](https://explore.qore.network/tx/3CC4BCA3CD5ED6E72C8A96730024546953EA7ACCF9C3BB0588A87011FD4B9787) | [Targets](https://explore.qore.network/tx/9216E085B2F89171B096EB41CE4051E1D889C59E609235723423E23C0082C8D2) | [Binding](https://explore.qore.network/tx/AA45045417BB35683FC2B067E8DA6F4FAF8F28FEEDA0195F226E1B6BFE77DF09) |
| Voter4 | [ML-DSA-87](https://explore.qore.network/tx/D2BDBA3A2A6D40ED0E9DCAF7F3D5FDDEC0C9E238C390D9E0C3A08B832F007860) | [ML-KEM-1024](https://explore.qore.network/tx/1DFBC30C9A1165898E46E4D3C55ADD710E5B64330D07D169AAE6501387FA23CE) | [Targets](https://explore.qore.network/tx/3A29CFC79D10F4B0C1D0BF49F927EA751D0CED82C50698EB53D44C6C69911C5A) | [Binding](https://explore.qore.network/tx/4AF97E6B6513B348AF7ED03683F276631C375C4B4C2AD64ED5A4082A2C20CB4D) |
| Voter5 | [ML-DSA-87](https://explore.qore.network/tx/E5955E74B680006F388A80011A983E852C56896DAD144F3F08005D8FF766BB3F) | [ML-KEM-1024](https://explore.qore.network/tx/83614A64FF900EA09FFF6A86D50EF4EC084F34FD537275BE52D2F4396D9C56D5) | [Targets](https://explore.qore.network/tx/B99945CD4FE238D1C8127892A8BADE4C458EC853DF247A91EA05D8E164E8F997) | [Binding](https://explore.qore.network/tx/5DE7BD5079374025D24CCCA277571142716ABDBF0C1BAF19712F7BA4037ADD51) |

At block **11,076,331**, the organiser’s private read returned `NotAllowed` and the public decryption request returned `NotPubliclyDecryptable`. These are reproducible `eth_call` results. Five choices were encrypted client-side against the Diana public key. The public input gateway returned HTTP 503 before attestation. Poll 1 reached its deadline at block 11,076,630 with zero votes included. **Diana ballot submission, threshold settlement and private receipts are pending.** The complete five-voter run below is on the local devchain.

Read the [Diana transcript](docs/proof/diana-e2e.json) and [deployment manifest](deployments/diana.json). With workspace dependencies installed, `node packages/node/src/diana/verify.mjs` checks the public receipts, runtime bytecode and bindings. The app’s `/diana` route reads the poll directly from the RPC and lets a visitor repeat the organiser’s request.

## Verify the local election in 5 minutes

With the ballot desk running, open the illustrated guides at [How it works](http://localhost:5191/docs/how-it-works), [Verify in 5 minutes](http://localhost:5191/docs/verify), [Threat model](http://localhost:5191/docs/threat-model) and [API reference](http://localhost:5191/docs/api). To review the checked-in evidence directly:

1. Open the [election transcript](docs/proof/local-e2e.json). Find five ciphertext sizes, the organiser's refused peek and the refused second vote.
2. Follow the three settlement receipts. Check the signer indices, receipt hashes and final counts of **2 / 2 / 1**. Compare each voter's unsealed choice with the ballot they cast.
3. On a prepared machine, run `./scripts/local.sh verify` to repeat the election, or `./scripts/local.sh app` to open a fresh ballot desk at <http://localhost:5191>. [Local setup](#run-it) · [Testing](TESTING.md)

![Secret Tally cover showing a folded ballot and a green ballot box](docs/shots/featured-16x9.png)

[375 px ballot](docs/shots/ballot-375.png) · [1440 px threshold reveal and voter receipt](docs/shots/reveal-1440.png) · [Film plan](docs/FILM.md)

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

Requires Node 22+, pnpm, Foundry, a running Docker engine and the locally built `fhish-relayer:local` image. Initialise the pinned submodule and install workspace dependencies. This checkout currently uses a local submodule URL.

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
  Before publishing, the submodule URL is switched from the local path to the public Fhish repository. Fhish itself
  credits the Fhish core (github.com/nickthelegend/kakushi/tree/main/fhe) and Zama's tfhe-rs.
- **QoreChain kits:** `@qorechain/pqc`, `@qorechain/qoreseal`. **Zama tfhe / node-tfhe** WASM, **viem**,
  **Foundry**, **React**, **Vite**.

Everything in `packages/` is new work from this fest.

## License

MIT, Copyright (c) 2026 Nivesh Gajengi.
