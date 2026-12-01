# Secret Tally film review

**1 minute 6 seconds.** The first frame shows Diana poll 2 with five ballots and the counts sealed. The opening two captions give the festival’s People’s Choice problem and what Secret Tally changes. The film has fourteen shots with burned-in English captions and an original instrumental score. [MP4](secret-tally.mp4) · [English captions](secret-tally.vtt) · [Contact sheet](contact-sheet.jpg)

## Evidence on screen

The organiser and five voter accounts used Diana for the public election. At block 11,078,686 the turnout was five, the public results array was empty, and both early decryption requests reverted. The riverside stage won 4 votes, the reading room received 1 and the garden received 0. Each voter’s client opened two signed envelopes and checked its own choice. The transcript publishes five match outcomes. [Transcript](../proof/diana-e2e.json) · [Manifest](../../deployments/diana.json)

The explorer shots show the native recipient-key registration, included vote, close, threshold settlement and private decryption request. Two adjacent product shots decode the actual Diana oracle events, including the count’s signer bitmap and the private request’s recipient key hash. The voting desk footage shows a separate, two-voter browser election on a local devchain. Its network label identifies each appearance. [Shot guide and explorer links](../FILM.md)

## Picture and sound

- Playwright recorded the working product and the testnet explorer. The cropped recordings, timings, original hashes and URLs are in the HyperFrames edit. It can be reopened in Studio with `npx hyperframes preview docs/film/edit`. [Timeline](edit/index.html) · [Shot manifest](edit/sources.json)
- The first review caught loading spinners on two explorer receipts. The final edit uses loaded, enlarged transaction details, shows Bob activating **Unseal my ballot**, and cuts from each technical explorer receipt to its decoded event. The weakest image is the desktop explorer’s dense text at phone width. The permanent captions name the action, and the shot guide provides its full-size receipt.
- The HyperFrames runtime, layout, contrast, motion and craft checks passed. The linter’s single timeline-density advisory reflects the fourteen ordered clips kept together for editing. Review covered the fourteen shots, cut boundaries, phone-width sheets and frames decoded from the delivered MP4.
- The Chatterbox service on localhost port 8004 was unavailable. The film uses captions and an original instrumental track. Audio measurement gave a mean of **-28.8 dBFS** and a peak of **-16.3 dBFS**. Listening on physical speakers remains unverified.

## Export

| Property | Verified value |
|---|---|
| Video | H.264, 1280 × 720, 24 fps, 1,584 frames |
| Audio | AAC, 48,000 Hz, 2 channels |
| Playback | Full audiovisual decode completed without errors. The black-frame detector found no intervals of 0.1 seconds or longer. |
| SHA-256 | `f36377d26ff0f072e078138f70860f70a1fbb6c6a53f68fcdc3a94278930e9eb` |

Select **Testnet** when following the explorer links. [Public verification instructions](../../TESTING.md)
