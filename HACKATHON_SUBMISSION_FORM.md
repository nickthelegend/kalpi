# Build Before Q-Day: project form (draft)

| Field | Value |
|---|---|
| Name | Secret Tally |
| Category | Encrypted Apps (team of 1–4) |
| One line | Votes whose running count nobody can see, not even the organiser: ballots encrypted in your browser and signed with your ML-DSA-87 key, counted blind with FHE, decrypted by 2 of 3 nodes at close, and your own ballot sealed back to your ML-KEM-1024 key |
| Team | Nick (nickthelegend), Manikanta: **Nick** registers both |
| Repository | **Nick**: public MIT repo, on his yes. The `vendor/fhish` URL switches to the public Fhish repo at the same time |
| Video (≤ 3 min) | **Nick**: from docs/FILM.md |
| Cover image | **Nick** (fallback: the app at 1600 × 900) |
| Testnet addresses | **BLOCKED until funded** (docs/DEPLOY.md) |
| Kits used | `@qorechain/pqc`, `@qorechain/qoreseal`; the pqcVerify and pqcKeyStatus precompiles; Fhish (credited) |

## Description

Most "private voting" hides counts by promise. Secret Tally hides them by math:
- Your choice is encrypted in your browser and signed with your QoreChain post-quantum key.
- The contract adds it to encrypted counts that no key can open early; the organiser's attempt is refused on chain.
- One ballot per registered ML-DSA-87 key.
- At close, two of three independent nodes decrypt the totals, and the chain checks their ML-DSA-87 signatures.
- You can unseal your own ballot, sealed to your ML-KEM-1024 key, and nobody else can.

## How it's made

- **Contracts:** a Solidity contract on Fhish's FHE library (eq, select and add on ciphertexts).
- **Relayer:** Fhish's tfhe-rs relayer and 2-of-3 decryption committee.
- **Browser:** tfhe WASM to encrypt; ML-DSA-87 signing in the browser; QoreSeal to open receipts.
- **Tests:** 6 contract tests, and a scripted election with five voters, three refusals and a [2, 2, 1] result.
- **App:** a ballot-paper interface checked in the browser.

## Nick's remaining steps

1. Register Nick and Manikanta (GitHub + X + QoreX testnet address).
2. Faucet: fund the deployer and voters.
3. Say yes to the public push (Fhish first, then this repo with the submodule URL updated).
4. The cover image.
5. Record the film.
6. Put the qor1 addresses on the project page.
