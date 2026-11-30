# Film plan (3:00 cap, target 2:30)

Open on the live app. Real output only, one local Chatterbox voice, and the local devchain labelled on screen
unless testnet is funded.

| Time | Beat | On screen | Voice |
|---|---|---|---|
| 0:00 | The ballot | Alice marks "Scoped EVM windows by default", presses *Seal & cast*; the step log ticks through "encrypt in this tab… 16,883 bytes… sign with your ML-DSA-87 key… counted into sealed tallies" | "This vote was encrypted in this tab and signed with a post-quantum key. The chain just counted it without reading it." |
| 0:15 | The problem | The "Sealed until close" card | "Most private polls hide the count by promise. The organiser could look; they promise not to. Here, nobody can." |
| 0:30 | Try to peek | Bob presses *Try to peek* → "refused on chain: NotAllowed" | "Even the organiser can't open a running count. There's no key to open it early." |
| 0:50 | One key, one ballot | Terminal: the e2e line "the same ML-DSA-87 key votes again → AlreadyVoted" | "Each ballot is signed with the voter's registered post-quantum key, and that key votes once." |
| 1:05 | Close and count | *Close & count* → "waiting for 2-of-3 signed decryptions" → bars fill: 1 / 1 / 0 | "At close, two of three independent nodes decrypt the totals. The chain checks their signatures before it writes the result." |
| 1:30 | Your receipt | *Unseal my ballot* → "node 0… node 1… signature verified… You voted for ML-KEM wallet recovery · yours only" | "And you can unseal your own ballot, sealed to your ML-KEM key. Nobody else can." |
| 1:55 | Proof | `forge test` (6 passed); the e2e result [2, 2, 1] and five receipts | "Real lattice cryptography end to end, on Fhish." |
| 2:15 | Close | The ballot-paper mark | "Secret Tally. Counted in the dark, opened together." |
