# Codex brief: Secret Tally, votes whose running count nobody can see (QoreChain, Encrypted Apps)

This is Nick's second entry for QoreChain "Build Before Q-Day" in the **Encrypted Apps** category. **Deadline: 2 Dec 2026, 23:59 UTC**: the project page freezes then and there is no submit button. Finish by **Dec 2, 12:00 UTC**.

Read first:
- `/Volumes/Extreme SSD/Projects/grokbot/research/qorechain/`: IDEAS.md (idea #2), rules.txt, faq.txt, prizes.txt, kits.txt and start.txt.
- Docs: https://docs.qorechain.io (append .md to any page).

## What it builds on
**Fhish on QoreChain** at `/Volumes/Extreme SSD/Projects/grokbot/projects/fhish-qore`, built by another agent during the fest. It provides:
- FHE.sol (euint64/ebool, fromExternal, add/select/le, ACL);
- the tfhe-rs engine and the coprocessor, which posts ML-DSA-87-signed batches verified by QoreChain's pqcVerify precompile 0x…0a01;
- 2-of-3 threshold decryption with ML-DSA-87-signed shares;
- QoreSeal ML-KEM-1024 sealed user decryption;
- the watchtower;
- the Docker relayer (`scripts/docker-up.sh`);
- a local devchain with the real PQC precompiles.

Read its README, TESTING.md, docs/DEPLOY.md and docs/THREAT_MODEL.md.

**Use Fhish as a dependency; do not copy it.**
- Reference its contracts through a Foundry remapping and its node packages through a pnpm `file:`/`link:` dependency or workspace path.
- Credit it in the README.
- **Do NOT edit files inside fhish-qore.** Another agent owns it. If you need a change there, write it down in `docs/FHISH-REQUESTS.md` and keep going.

## Product
Secret Tally is a vote or poll where every ballot is encrypted in the voter's browser and the chain adds the ballots up while they stay encrypted.
- **Hidden counts:** nobody can see the running count, not the organiser, not the relayer, and not any single decryption node.
- **One ballot per voter:** each ballot is bound to the voter's ML-DSA-87 key, registered on chain and checked with pqcKeyStatus 0x…0a02, plus pqcVerify on the ballot.
- **At close:** the final totals are revealed only through the 2-of-3 ML-DSA-87-verified threshold decryption. The contract stores a receipt (totals, batch, signers).
- **Ballot receipt:** each voter can unseal their own ballot with ML-KEM-1024 (QoreSeal) in their browser.
- **Hook for the README and film:** the fest's own People's Choice vote hides its counts until 16 Dec by promise. Secret Tally hides them by math.

**Encrypted Apps requirements.** Meet each one and show each in a README table:
1. ML-KEM-1024 encryption.
2. Registered recipient keys.
3. ML-DSA key binding.
4. Client-side encryption and decryption.

**Rubric** (every category): works as described 25 / QoreChain tech, verified in the repo and on chain, 25 / PQ correctness 20 / originality 15 / clarity, UX and docs 15.

## Deliverables (null-402 bar)
- **Repo:** `projects/secret-tally`, a pnpm monorepo with `packages/contracts` (Foundry), `packages/web` and `packages/mcp` (read-only).
- **Licence:** MIT, `Copyright (c) 2026 Nivesh Gajengi`.
- **Contracts:**
  - `SecretTally.sol`: create a poll with options and a close time; `castBallot(externalEuint64[] or a one-hot encrypted choice, proof, ML-DSA sig)`; a homomorphic per-option add; `close()` requests the threshold decryption; `fulfill` stores verified totals.
  - Prevent double votes and votes after close.
  - Foundry tests with real ML-DSA-87 through FFI, never a canned true. Cover: double vote, late vote, a tampered signature, a wrong ballot shape (an encrypted choice that isn't one-hot must count zero, enforced homomorphically), and reveal before close.
- **E2E** against the Fhish Docker relayer and devchain: 5+ voters cast encrypted ballots → no count is visible → close → threshold reveal → totals match → each voter unseals their own receipt. Save the proof JSON in `docs/proof/`.
- **Web:** create a poll, vote, a live "ballots cast: N (counts hidden)" view, and the result after reveal.
  - Polished and distinct from Fhish's dashboard: civic and calm, not crypto-neon.
  - Mobile at 375 px and desktop at 1440 px, with clear empty, loading, error and "Setup required" states.
  - Screenshots in `docs/shots`.
- **Docs:** README, TESTING.md with real counts, AI_USAGE.md (for Best AI-Native), HACKATHON_SUBMISSION_FORM.md, a 3-minute film plan, and `docs/NICK.md` with Nick's steps (faucet, register, push, video).
- **Live testnet** (qorechain-diana, chain 9800) is BLOCKED until Nick funds test QOR. Write a deploy script and runbook that reuse the Fhish deployment once that is live.

## Rules
- No mocks, no fake success, no seeded results. Never print or commit secrets. Mark anything missing as BLOCKED.
- Commit after each meaningful step, with messages that describe only that diff. **Never push and never create a GitHub repo.**
- **The Mac is tight:** about 4 GB free disk and low RAM.
  - Do not build new Docker images. Reuse Fhish's image and devchain, starting them with its scripts only when you need them and stopping them after.
  - Kill only the PIDs you start, and stop everything at the end.
  - Another agent may be running the Fhish relayer. Check `docker ps` first and reuse it if it's up; don't tear down containers you didn't start.
- Finish with `git log --oneline` and a summary.
