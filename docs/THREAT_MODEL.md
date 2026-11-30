# Secret Tally threat model

Secret Tally runs on Fhish, so Fhish's threat model applies in full (`vendor/fhish/docs/THREAT_MODEL.md`): TFHE
ciphertexts, ML-DSA-87 attestations checked by pqcVerify, a 2-of-3 decryption committee, settlement with fraud proofs,
and ML-KEM-1024 sealed user decryption. This page covers what voting adds.

| # | Threat | Defence |
|---|---|---|
| V1 | The organiser (or anyone) watches the running count and steers the vote | Tallies are ciphertexts allowed to the contract only. There is no user decryption of them (`NotAllowed`) and no public decryption before `close` (`NotPubliclyDecryptable`). Only `close`, after the end block, makes them decryptable |
| V2 | Ballot stuffing: one person votes many times | One ballot per registered ML-DSA-87 key. The key must be the sender's registered QoreChain post-quantum key with proven possession (`pqcKeyStatus`), and its hash is the nullifier. See limit 1 for Sybil accounts |
| V3 | A stolen or replayed ballot | The ballot signature covers (chain, contract, election, input handle, voter), and the Fhish input handle is bound to the voter and this contract. A ballot can't be moved to another voter, election or contract |
| V4 | A quantum attacker forges ballots or results | Ballots, inputs, batches and decryption results are all ML-DSA-87; a voter's ECDSA key alone can't vote (it needs the ML-DSA-87 signature) |
| V5 | A malformed ballot (out-of-range choice) skews a count | For each option the contract adds `select(choice == i, 1, 0)`, so any choice counts at most once. An out-of-range choice counts nowhere (a blank ballot) |
| V6 | Someone learns how a voter voted | The ballot is a ciphertext only the voter (and the contract) is allowed on. The receipt is sealed to the voter's ML-KEM-1024 key |
| V7 | A wrong count is posted | Fhish settlement: anyone can re-run the eq/select/add operations and challenge; counts settle only from final, unchallenged batches with 2 node signatures |
| V8 | Early close | `close` reverts until the end block |

## Known limits, said plainly

1. **Sybil resistance is per key, not per person.** Anyone can make many accounts with registered post-quantum keys.
   A real election adds an eligibility list (for example an allowlist of keys or a credential), which this build does
   not include.
2. **Coercion and vote buying.** A voter can unseal their own ballot and show it, so a receipt proves how they
   voted. Receipt-freeness needs re-voting or re-randomisation; it is not built.
3. **Ballot counts are public.** How many ballots were cast, and when, is visible on chain; only the choices are
   hidden.
4. **Everything Fhish lists:** trusted-dealer key generation, no post-quantum proof of plaintext knowledge for
   inputs, and an honest majority of the committee.

5. **The local account picker is for a shared devchain demonstration.** Its EVM accounts use Fhish's public development mnemonic. Browser-generated post-quantum and receipt keys remain in that browser profile. A local RPC operator controls the development chain. These accounts are unsuitable for a binding public election.
