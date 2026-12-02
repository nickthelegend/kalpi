# Kalpi submission handoff

The submission deadline supplied for QoreChain Encrypted Apps is December 2, 2026 at 23:59 UTC.

| Item | Evidence |
|---|---|
| Winner-only demonstration | Five ballots, Book exchange at index 0, one threshold request, signers 0 and 2. [Settlement](https://explore.qore.network/tx/14CC8DE7DCB2197ED041FBF121E0DEB66AE6A1704C032D056EFBFA285EEB307D) · [Transcript](proof/diana-winner.json) |
| Public refusal count | One recorded refusal through block 11,103,546. [Mined request](https://explore.qore.network/tx/3CDCA4E5E755CBE1ACBD9E2414074339209B21845E623F104C6F491FA5806231) |
| Funding | Fhish deployer debit 1.471125 test QOR. [Bank transfer](https://explore.qore.network/tx/B8D9C42F7E53CEA8F17F7958B935F868B56150CB5EEA73B25EA40D7D6E378708) |
| Full-count comparison | The older poll published 1 / 4 / 0 and five clients recorded receipt matches. [Diana history](proof/diana-e2e.json) |
| Wallet-format signing | The v2 transcript identifies the browser harness and relayer ballots. [Wallet evidence](proof/diana-v2.json) |
| Submission materials | [Public repository](https://github.com/nickthelegend/kalpi) · [2:56 film on Google Drive](https://drive.google.com/file/d/1Y8YeN7aAIN7lAFGsjfjqyi7Z_Ypj-XWG/view) · [Repo copy](film/kalpi.mp4) · [Cover, 1440 × 810](shots/featured-kalpi-16x9.png) · [Form draft](../HACKATHON_SUBMISSION_FORM.md) |

The entry owner handles registration, the public video URL and form submission. For judging, use the [claims table](../README.md#claims-and-evidence) and [verification commands](../TESTING.md).

The hosted winner panel passed its current 375 px and 1440 px checks. The UI’s reveal-event lookup currently uses the latest block as its upper bound. Diana enforces a 10,000-block log range. The recorded settlement block, 11,103,830, is sufficient for both bounds when looking up this receipt during judging. The SDK already bounds and pages the separate refusal lookup. [UI lookup](../packages/app/src/public/winner.js) · [Settled block](proof/diana-winner.json) · [SDK index](../packages/sdk/src/index.mjs)
