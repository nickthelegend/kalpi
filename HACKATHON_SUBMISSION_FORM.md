# Build Before Q-Day: Kalpi project page

Each field below is ready to paste into the build.qorechain.io project page, in page order. Every figure links to a proof file in this repo or a live endpoint. The page freezes at the deadline, **December 2, 2026 23:59 UTC**.

| Field | Paste this |
|---|---|
| Project name | Kalpi |
| Category | Encrypted Apps |
| One-line pitch | Run an encrypted poll on QoreChain and publish only the winning option. |
| Repository | https://github.com/nickthelegend/kalpi (public, [MIT](LICENSE)) |
| Live URL | https://kalpi-qorechain.vercel.app |
| Video (2:56) | https://drive.google.com/file/d/1Y8YeN7aAIN7lAFGsjfjqyi7Z_Ypj-XWG/view · repo copy [docs/film/kalpi.mp4](docs/film/kalpi.mp4) · [shot list](docs/FILM.md) |
| Cover image | [docs/shots/featured-kalpi-16x9.png](docs/shots/featured-kalpi-16x9.png): 1440 × 810 PNG, 16:9, 156 KB. The live landing, cropped from the 1440 px capture. (The older `featured-16x9.png` still shows the earlier name, Secret Tally. Do not use it.) |
| Team | Nivesh Gajengi (GitHub nickthelegend) and Manikanta Srigade. Encrypted Apps allows 1 to 4 members, and each member must finish registration (GitHub, X, QoreX testnet address). |
| Special awards | Best AI-Native Build ([AI_USAGE.md](AI_USAGE.md)) and People's Choice |

## Short description

Kalpi is an encrypted poll on QoreChain. The client encrypts each ballot with TFHE, the voter signs it with a registered ML-DSA-87 key, and the contract adds it to the tally while it is still encrypted. Nobody, the organiser included, can read a running count. After the deadline, two of three Fhish committee nodes sign open either the full count or only the winning option, as the organiser fixed when creating the poll.

## Description (long)

In most polls, the organiser or anyone watching the chain can see a running count. Kalpi keeps every count encrypted until the poll closes. The organiser chooses the disclosure when creating the poll: the full count, or only the winner.

On QoreChain's Diana testnet:
- **Winner-only poll.** "Which reading programme should open first?" received five ballots. At block 11,103,830, committee nodes 0 and 2 settled option 0, **Book exchange**. The oracle received one public decryption request, and all three option counts stay sealed. ([settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D), [transcript](docs/proof/diana-winner.json))
- **Refused peek.** The organiser's mined request for a running count was refused and recorded as `PeekRefused` at block 11,103,546. ([transaction](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231))
- **Full-count poll.** Poll 2 opened 1 / 4 / 0, with each count signed open by two committee nodes. Each of the five voters opened their own ballot receipt, sealed to their ML-KEM-1024 + X25519 key. ([transcript](docs/proof/diana-e2e.json))
- **QoreX wallets.** A judges' poll accepts ballots signed in a QoreX wallet. QoreX signs messages with the account's ML-DSA-87 key but cannot send EVM transactions yet, so a relayer submits them. The relayer cannot change or replay a ballot. ([recorded ballots](docs/proof/diana-v2.json))

Anyone can re-check the winner with `node packages/node/src/diana/verify-winner.mjs`, which uses only public Diana endpoints.

**Testnet limits.** Kalpi runs on the shared Fhish testnet deployment. There, one operator runs all three committee nodes and a trusted dealer created the key, so two colluding nodes could decrypt. The input-validity proof is pairing-based and has classical security. A quantum attacker could forge input validity, which alone reveals no ballot. Voter addresses, turnout and timing are public, one person can register several keys, and the operator controlled the test voters. ([threat model](docs/THREAT_MODEL.md))

## How it's made

- **Contract:** `KalpiPoll.sol`, built on Fhish's `FHE.sol`. Each ballot adds an encrypted 0 or 1 to every option using equality and selection. A winner-only close computes the argmax with encrypted comparisons, max and selection. Ties keep the lower index, and only the final index handle is made public.
- **Post-quantum checks:** each ballot must carry the voter's registered ML-DSA-87 key (`pqcKeyStatus`) and a signature over the chain, contract, poll, encrypted input and voter (`pqcVerify`). The key hash is the nullifier, so each key casts one ballot per poll. Receipts are sealed to ML-KEM-1024 + X25519 with QoreSeal.
- **Fhish:** the executor, decryption oracle, committee, settlement and seal registry come from Fhish, pinned as a submodule.
- **Client and SDK:** a React app on Vercel and `@kalpi/sdk` on viem.
- **Tests:** all 14 Kalpi Foundry tests passed, with real ML-DSA signatures through FFI. The pinned Fhish suites passed 35 Foundry, 7 Rust engine, 4 devchain, 3 Node and 1 MCP checks. ([results](docs/proof/verification.json), [TESTING.md](TESTING.md))
- **AI use:** Codex assisted with the contract, SDK, tests, operator scripts and docs. Claude assisted with the web interface and branding. ([AI_USAGE.md](AI_USAGE.md))

## Kits and network features

Tick only these; each is named in a dependency file and used in code.

- **Kits:** `@qorechain/pqc`, `@qorechain/qoreseal`, `@qorechain/qoresign`, `@qorechain/qorex-rainbowkit`, `@qorechain/qorex-types`, `@qorechain/qorex-wallet-mock`.
- **Network features:** Solidity `pqcVerify`, Solidity `pqcKeyStatus`, ML-DSA-87 key registration, QoreX message signing (ML-DSA-87) and scoped EVM windows.

## QoreChain addresses

Each EVM address and its qor1 form encode the same 20 bytes (bech32, prefix `qor`). Paste the qor1 column into **Testnet addresses**. Sources: [deployments/diana.json](deployments/diana.json), [docs/proof/diana-winner.json](docs/proof/diana-winner.json), [docs/proof/diana-e2e.json](docs/proof/diana-e2e.json) and [docs/proof/diana-v2.json](docs/proof/diana-v2.json).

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

## Still to do on the page (Nick)

1. Check that both members' registrations are complete and that Manikanta has accepted the team invite.
2. Paste the fields above, upload `docs/shots/featured-kalpi-16x9.png`, add the video link and the qor1 addresses, then press **Check again**.
