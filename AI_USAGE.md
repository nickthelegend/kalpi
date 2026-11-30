# How AI was used to build Secret Tally

Secret Tally was built by **Claude Code** (Anthropic, Claude Opus 5.5) working as Nick's coding agent, in the same
session that built Fhish on QoreChain, right after it.

## Workflow

1. Nick chose the idea ("Secret Tally", idea #2 in the fest research) and asked for it as a separate entry built on
   Fhish, with its own repo, app and docs.
2. The agent designed the counting rule: one encrypted choice per ballot, with
   `tally_i += select(choice == i, 1, 0)`, so any ballot counts once or not at all. It also designed the ML-DSA-87
   ballot binding (pqcKeyStatus + pqcVerify, with the key hash as nullifier).
3. It wrote the contract and 6 tests, the e2e election, the local stack, the app and these docs, and ran every test
   and the browser flow it reports.
4. **Fixes found by testing:**
   - a test-ordering bug (`expectRevert` consumed by an argument's call);
   - option labels moved on chain so voters don't trust an off-chain file;
   - an honest gap recorded for diana: wallet signing with the registered ML-DSA-87 key is not built.

## Generated work

All code in `packages/` and every document. The FHE protocol underneath is Fhish (same fest, credited).

## Human contribution

- **Nick:** chose the idea and the category, set the rules (no mocks, no secrets printed, no push without his yes),
  and does registration, faucet funding, the film and the publish decision.
- **Manikanta:** team member.
- Review of the diff and claims happens before the public push.

### Submission artwork

The built-in image generator produced the [ballot desk and guide illustrations](packages/app/public/art/) and the [cover background and film stills](docs/art/). The images are editorial illustrations. The voting evidence comes from the real runs in `docs/proof/` and the browser captures in `docs/shots/`.

The prompt series used a municipal design archive as its visual reference, with matte book cloth, warm ivory paper, pine green, brass and directional daylight. The desk subjects were a sealed ballot box, open paper tray, writing slope and privacy screen. The four guides use a folded ballot, loupe, three archive boxes and card catalogue. The cover pairs a folded ballot with a dark green box. The film stills depict registration, encryption, counting, the deadline, quorum, a private receipt, a library, a garden, a riverside path, a register and a key.
