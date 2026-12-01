# Secret Tally submission film

The film opens on Diana poll 2 with five ballots in and the counts still sealed. The voting desk shows the separate local browser election. Diana voters used the command-line client and the same registered-key protocol. The network label stays visible through every cut. [Watch the captioned film](film/secret-tally.mp4) · [Review](film/REVIEW.md)

| Start | On screen | Evidence |
|---|---|---|
| 0:00 | Five ballots on the live Diana register while voting is open | [Poll opening](https://explore.qore.network/tx/EBDEA8D69E05BC9033399B96CF8C0BBE015FB306FBA6A0EC7BE4C2317497B5E9) |
| 0:05 | A voter chooses and seals a ballot in the local browser | [Voting desk](../packages/app/src/App.jsx) |
| 0:10 | The local browser records TFHE encryption, signing and inclusion | [Browser client](../vendor/fhish/packages/dashboard/src/lib/fhish.js) |
| 0:14.5 | Voter 1 registers a recipient key on Diana | [Registration](https://explore.qore.network/tx/6951216C603CED89E67DFEA90341F67F06DFEE5FE2DF9EF181FBED305010D8C0) |
| 0:20.5 | Voter 3’s encrypted ballot lands in block 11,078,678 | [Ballot](https://explore.qore.network/tx/F9FB53D52B3A5877CE3A59C3B7B6352BD84E482CE6CE0F9B57A2DE20AE6777B1) |
| 0:26 | The organiser asks for a running count. The oracle returns `NotAllowed` | [Pre-close calls](proof/diana-e2e.json) |
| 0:31.5 | Poll 2 closes in block 11,078,969 | [Close](https://explore.qore.network/tx/2A89477750438D75494CFDDD78E53FBD035E23DCC3927117EAA5B557E62E1082) |
| 0:37 | Diana accepts the reading room count signed by nodes 0 and 2 | [Threshold receipt](https://explore.qore.network/tx/0F135DB96DC463CCC8E2077243E1A5226207512B9E82F9B17CD532B1FCC685D2) |
| 0:40 | The app decodes the accepted count and committee signatures from the live oracle event | [Decoder](../packages/app/src/DianaReceipt.jsx) |
| 0:44 | The Diana register shows 1 reading room, 4 riverside stage and 0 community garden | [Final count to settle](https://explore.qore.network/tx/391EAD9138E5E6A89D4020FDF1BEDE06BE3576F07913B16DD4CEF2DCA49C239A) |
| 0:49 | Bob opens his own receipt in the local browser | [Unsealing implementation](../packages/app/src/App.jsx) |
| 0:54 | Voter 3 requests their private Diana receipt | [Request](https://explore.qore.network/tx/F2FC05BA9D6DF4F03A84C5C2860A59C68DD1985205033CEB0F4C14402FDA7FF6) |
| 0:57 | The decoded request identifies the voter, encrypted ballot handle and recipient key hash | [Event decoder](../packages/app/src/DianaReceipt.jsx) |
| 1:01 | All five clients verified their opened choices privately | [Client match records](proof/diana-e2e.json) |

The HyperFrames project contains the trimmed Playwright footage, caption tracks, fonts and instrumental score. The shot manifest records the originating URL, recording fingerprint, crop and in-point. [Editable timeline](film/edit/index.html) · [Shot manifest](film/edit/sources.json)
