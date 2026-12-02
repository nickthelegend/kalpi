# Kalpi submission film

The submission film runs 2:56 (2:56.4, 1920 × 1080, 30 fps). It opens on the live landing and seals a test ballot on the hosted voting desk. It then shows poll #2's results, the winner-only election, the organiser's refused peeks, Diana explorer receipts, the QoreX judges' poll, private receipts, a live read-only verifier run and the threat model's limits. A local Chatterbox voice narrates, and the burned-in captions match the caption file. [Watch on Google Drive](https://drive.google.com/file/d/1Y8YeN7aAIN7lAFGsjfjqyi7Z_Ypj-XWG/view) · [Repo copy](film/kalpi.mp4) · [Captions](film/kalpi.vtt) · [Export properties and hash](film/REVIEW.md) · [1 fps contact sheet](film/contact-sheet.jpg)

| Start | On screen | Evidence |
|---|---|---|
| 0:00 | The live landing. In most polls the organiser and anyone watching the chain can see a running count. Kalpi hides it with encryption. | [Live site](https://kalpi-qorechain.vercel.app) |
| 0:24 | A throwaway voter seals "The riverside stage" on the hosted desk. The site shows 18,810 bytes with a ZK input proof, a 4,627 B ML-DSA-87 coprocessor attestation matching the executor pin, and a signed ballot digest. Diana answers `VotingClosed` through `eth_call`, and nothing is sent. The wait plays at 3× behind a visible chip. | [Desk source](../packages/app/src/public/Public.jsx) |
| 1:00 | Poll #2 opened 1 / 4 / 0, each count signed by two committee nodes | [Last count settled](https://explore.qore.network/tx/391EAD9138E5E6A89D4020FDF1BEDE06BE3576F07913B16DD4CEF2DCA49C239A) · [Transcript](proof/diana-e2e.json) |
| 1:11 | Winner-only poll: Book exchange won, nodes 0 and 2 signed request #23, and every count stays sealed | [Threshold settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) · [Transcript](proof/diana-winner.json) |
| 1:25 | Live organiser peeks are refused. One mined `PeekRefused` is recorded at block 11,103,546. | [Mined refusal](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231) |
| 1:38 | Explorer: a ballot sent to KalpiPoll, the organiser's mined peek, and the settlement sent to the decryption oracle. The explorer flags the ballot's classical EVM signature inside a post-quantum authorised window. | [Ballot 1](https://explore.qore.network/tx/BD3798E9D1B05D79975712259D878E3EAF11C2D813CCC0722B47DCA42A553F86) |
| 2:00 | The QoreX judges' poll, live with its counts sealed. The registered ML-DSA-87 key is checked through `pqcKeyStatus` and `pqcVerify`. | [Recorded ballots](proof/diana-v2.json) |
| 2:10 | Private receipts sealed to each voter's ML-KEM-1024 + X25519 key, with five client matches | [Client match records](proof/diana-e2e.json) |
| 2:28 | `node packages/node/src/diana/verify-winner.mjs` runs against public Diana endpoints. Its output is shown verbatim, and the RPC wait plays at 10×. | [Verifier](../packages/node/src/diana/verify-winner.mjs) |
| 2:34 | Limits: one testnet operator runs all three committee nodes, two colluding nodes could decrypt, and input proofs are classical | [Threat model](THREAT_MODEL.md) |

The winner-only panel and the register (1:11–1:37) were recorded from a local build of commit 88149a2 that reads live Diana RPC. At recording time, the hosted panel's `WinnerRevealed` query ran from the poll's close to the chain head, crossed Diana's 10,000-block `eth_getLogs` limit and failed. Commit 5cdd021 bounds that query in source. The landing preview's title bar still reads "secret tally", the earlier name, in the deployed build.

The HyperFrames project in [film/edit](film/edit/index.html) belongs to the earlier 66-second cut, not this film.
