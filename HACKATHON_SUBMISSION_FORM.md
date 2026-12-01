# Build Before Q-Day: project form (draft)

| Field | Value |
|---|---|
| Name | Secret Tally |
| Category | Encrypted Apps (team of 1–4) |
| One line | The fest's own People's Choice vote hides its counts by promise. Secret Tally hides them by math. |
| Team | Nick (nickthelegend), Manikanta: **Nick** registers both |
| Repository | Nick supplies the public MIT repository URL for the form. The Fhish submodule points to its public GitHub repository. |
| Video (≤ 3 min) | [Submission MP4](docs/film/secret-tally.mp4) · [Review](docs/film/REVIEW.md) |
| Cover image | [Illustrated submission cover · 1600 × 900](docs/shots/featured-16x9.png) |
| Testnet addresses | [0x6e8d7af090a979a0a8fdfccce2b96a5231c795ca](https://explore.qore.network/tx/B2D40B595065B4BE4DA3C516B3D707C301FDFBEC5462D3540B5CDF1F021542A0) · [Diana evidence](docs/proof/diana-e2e.json) |
| Kits used | `@qorechain/pqc`, `@qorechain/qoreseal`; the pqcVerify and pqcKeyStatus precompiles; Fhish (credited) |

## Description

The fest's own People's Choice vote hides its counts by promise. Secret Tally hides them by math.

- Your choice is encrypted in your browser and signed with your QoreChain post-quantum key.
- The contract adds it to encrypted counts that no key can open early; the organiser's attempt is refused on chain.
- One ballot per registered ML-DSA-87 key.
- At close, two of three independent nodes decrypt the totals, and the chain checks their ML-DSA-87 signatures.
- You can unseal your own ballot, sealed to your ML-KEM-1024 key, and nobody else can.

## How it's made

- **Contracts:** a Solidity contract on Fhish's FHE library (eq, select and add on ciphertexts).
- **Relayer:** Fhish's tfhe-rs relayer and 2-of-3 decryption committee.
- **Browser:** tfhe WASM to encrypt; ML-DSA-87 signing in the browser; QoreSeal to open receipts.
- **Tests:** Six contract tests. The five-voter Diana run returned 1 / 4 / 0 and five matching private receipts. The separate local regression returned 2 / 2 / 1.
- **App:** a ballot-paper interface checked in the browser.

## Nick's remaining steps

1. Register Nick and Manikanta (GitHub + X + QoreX testnet address).
2. Select Testnet and verify the [five-voter Diana run](docs/proof/diana-e2e.json).
3. Supply the public project URL when ready.
4. Upload the finished film and paste its public URL.
5. Put the qor1 addresses on the project page.
