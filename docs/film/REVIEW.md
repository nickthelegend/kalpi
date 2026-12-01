# Kalpi film review

The submission film runs 2:56. It opens on the live landing and seals a test ballot on the hosted voting desk. It then shows the poll #2 results, the winner-only election, the organiser's refused peeks, three Diana explorer receipts, the QoreX judges' poll, private receipts, a live read-only verifier run, and the threat model's limits. The burned-in captions match the caption file. [MP4](kalpi.mp4) · [Captions](kalpi.vtt) · [1 fps contact sheet](contact-sheet.jpg)

| Export property | Evidence |
|---|---|
| 2:56.4, 5,292 frames, 1920 × 1080 H.264 at 30 fps | Inspect the video stream with `ffprobe -show_streams`. [Export](kalpi.mp4) |
| Stereo AAC at 48 kHz, −16.5 LUFS integrated | Inspect the audio stream with the same command. The narration uses local Chatterbox, and the music bed is synthesized locally. [Export](kalpi.mp4) |
| SHA-256 `3d6ff271fdaef84a1f62bc921d27d7abd3530ceb2a14f060c6cce32e37cb3c89` | Reproduce with `shasum -a 256 docs/film/kalpi.mp4`. [Export](kalpi.mp4) |

| Start | On screen | Evidence |
|---|---|---|
| 0:00 | Live landing: the organiser and anyone watching the chain can see a running count in most polls, and Kalpi hides it by math | [Live site](https://kalpi-qorechain.vercel.app) |
| 0:24 | A throwaway voter seals "The riverside stage". The site shows 18,810 bytes with a ZK input proof, a 4,627 B ML-DSA-87 coprocessor attestation matching the executor pin, and a signed ballot digest. Diana answers `VotingClosed` through `eth_call`. Nothing is sent. The wait plays at 3× with a visible chip. | [Desk source](../../packages/app/src/public/Public.jsx) |
| 1:00 | Poll #2 opened 1 / 4 / 0, each count signed by two committee nodes | [Last count settled](https://explore.qore.network/tx/391EAD9138E5E6A89D4020FDF1BEDE06BE3576F07913B16DD4CEF2DCA49C239A) |
| 1:11 | Winner-only poll: Book exchange won, nodes 0 and 2 signed request #23, and every count stays sealed | [Threshold settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) |
| 1:25 | Live organiser peeks are refused. One mined `PeekRefused` is recorded at block 11,103,546. | [Mined refusal](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231) |
| 1:38 | Explorer: a ballot sent to KalpiPoll, the organiser's mined peek, and the settlement sent to the decryption oracle. The explorer flags its classical EVM signature inside a post-quantum authorised window. | [Ballot 1](https://explore.qore.network/tx/BD3798E9D1B05D79975712259D878E3EAF11C2D813CCC0722B47DCA42A553F86) |
| 2:00 | QoreX judges' poll, live with its counts sealed. The registered ML-DSA-87 key is checked through `pqcKeyStatus` and `pqcVerify`. | [Recorded ballots](../proof/diana-v2.json) |
| 2:10 | Private receipts sealed to each voter's ML-KEM-1024 + X25519 key, with five client matches | [Client match records](../proof/diana-e2e.json) |
| 2:28 | `node packages/node/src/diana/verify-winner.mjs` runs against public Diana endpoints. Its output is shown verbatim, and the RPC wait plays at 10×. | [Verifier](../../packages/node/src/diana/verify-winner.mjs) |
| 2:34 | Limits: one testnet operator runs all three committee nodes, two colluding nodes could decrypt, and input proofs are classical | [Threat model](../THREAT_MODEL.md) |

The winner-only panel and the register (1:11–1:37) were recorded from a local build of commit 88149a2 that reads live Diana RPC. In that build, the `WinnerRevealed` log query in `packages/app/src/public/winner.js` is bounded to 10,000 blocks after close. On December 2, the hosted query from close to the chain head crossed Diana's 10,000-block `eth_getLogs` limit, and the hosted panel began reporting "Missing or invalid parameters". The landing preview's title bar still reads "secret tally" in the deployed build. The earlier 66-second film's HyperFrames project remains in [edit](edit/index.html).
