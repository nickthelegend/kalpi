# PQC audit notes

Every place Secret Tally and the Fhish contracts it runs on call QoreChain's two PQC precompiles, what each call
protects, and the tests and live transactions that exercise it. Written for the QCAI audit (Post-Quantum dApp track
FAQ: "explain your PQC design in docs/AUDIT.md").

## The two precompiles and how they are called

Both are reached only through one library, [`PQC.sol`](../vendor/fhish/packages/contracts/src/lib/PQC.sol):

| Function | Precompile | Guard |
|---|---|---|
| `PQC.verify(pubkey, signature, message)` | `pqcVerify(bytes,bytes,bytes)` at `0x…0a01` | Returns `false` unless the key is 2,592 bytes and the signature 4,627 bytes (ML-DSA-87). Reverts with `PqcPrecompileNotActive` unless the precompile answers with exactly 32 bytes, so an inactive precompile can never read as "valid". |
| `PQC.verifyDigest(pubkey, signature, digest)` | same | `verify` over the 32 raw digest bytes, the form every Fhish attestation uses. |
| `PQC.keyStatus(account)` | `pqcKeyStatus(address)` at `0x…0a02` | Reverts with `PqcPrecompileNotActive` unless the answer is at least 128 bytes. Callers require `registered`, algorithm `1` (ML-DSA-87) and `possessionProven`. |

The addresses are written in lowercase constants (the QoreChain FAQ warns that a mixed-case literal is rejected).

## Call sites

### Secret Tally ([`SecretTally.sol`](../packages/contracts/src/SecretTally.sol))

| # | Call | Where | What it protects |
|---|---|---|---|
| ST-1 | `PQC.keyStatus(voter)` | `_checkVoter`, used by `vote` and `voteSigned` | One ballot per real QoreChain identity: the voter must hold a registered, possession-proven ML-DSA-87 key, and the key presented with the ballot must be that key. Its hash is the nullifier (`voted[id][keccak256(pk)]`), so the same key cannot vote twice through either entry point. |
| ST-2 | `PQC.verifyDigest(pk, sig, ballotDigest(id, handle, msg.sender))` | `vote` | The ballot was authorised by that key. The digest binds the domain `SECRET_TALLY_BALLOT_V1`, the chain id, this contract, the poll, the attested encrypted input handle and the sender, so a signature cannot be moved to another poll, contract, chain, input or voter. |
| ST-3 | `PQC.verify(pk, sig, walletBallotMessage(id, handle, voter))` | `voteSigned` | The same authorisation when the voter signs in their own QoreX wallet. QoreX signs `"qorechain-msg-v1|" + chainId + "|" + text` with the account's registered ML-DSA-87 key; the contract rebuilds those bytes with the text `"Secret Tally ballot 0x<ballotDigest>"`, so ST-2's bindings carry over. The input is attested to the relayer (`msg.sender`), so a copied ballot cannot be submitted by anyone else, and only the voter is allowed on the encrypted ballot afterwards. |

### Fhish (the FHE coprocessor this app runs on, [`vendor/fhish`](../vendor/fhish), credited)

| # | Call | Where | What it protects |
|---|---|---|---|
| F-1 | `PQC.verifyDigest(pk, sig, inputAttestationDigest(...))` plus a pinned `keccak256(pk) == coprocessorKeyHash` | `FhishExecutor.verifyInput` | An encrypted input enters only with the coprocessor's ML-DSA-87 attestation, bound to the ciphertext digest, user, app, chain and executor. The voting desk on the live site checks this same signature in the browser against the key hash it reads from the executor. |
| F-2 | `PQC.verifyDigest(pubkey, signature, batchDigest(...))` | `FhishSettlement.postBatch` | Batches of encrypted results are posted only under the bonded coprocessor's ML-DSA-87 key. |
| F-3 | `PQC.verifyDigest(pks[i], sigs[i], digest)` with pinned node key hashes, distinct nodes and a threshold of 2 | `FhishCommittee.verifyQuorum`, called by `FhishDecryptionOracle.fulfill` and `FhishSettlement.resolve` | A count is opened (and a fraud verdict issued) only with two of the three committee nodes' ML-DSA-87 signatures over the exact request, handle, ciphertext digest and value. This is the 2-of-3 reveal on the live site. |
| F-4 | `PQC.verifyDigest(mldsaPublicKey, bindingSignature, bindingDigest(...))` | `SealKeyRegistry.register` | A voter's QoreSeal recipient key (ML-KEM-1024 + X25519), to which their private ballot receipt is sealed, is bound by a signature of their ML-DSA-87 key. |
| F-5 | `PQC.keyStatus(msg.sender)` | `SealKeyRegistry.register` (with `requireChainPqcKey`, set on QoreChain) | That ML-DSA-87 key is the account's registered, possession-proven chain key, so nobody can register a receipt key for someone else. |

## Tests

The Foundry tests etch a harness at `0x…0a01` that answers `pqcVerify` with a real ML-DSA-87 verification through
the official `@qorechain/pqc` library over FFI (never a canned answer), and a registry at `0x…0a02` standing in for
the native key records. The ballot signatures in the wallet tests are made over `@qorechain/qoresign`'s own
`messagePqSignBytes`, the format QoreX signs.

| Call | Accepts | Rejects |
|---|---|---|
| ST-1 | [`test_oneBallotPerRegisteredMlDsaKeySignedByThatKey`](../packages/contracts/test/SecretTally.t.sol), [`test_aQorexWalletSignedBallotIsRelayedAndCounted`](../packages/contracts/test/SecretTally.t.sol) | a second ballot from the same key (`AlreadyVoted`, both entry points); another account's key; an account with no registered key (`NotYourChainKey`); a wallet ballot credited to someone else |
| ST-2 | `test_runningCountsAreUnreadableThenTheCommitteeRevealsTheResult` (5 ballots) | a signature over another ballot (`BadBallotSignature`) |
| ST-3 | `test_aQorexWalletSignedBallotIsRelayedAndCounted` | [`test_aRelayerCannotAlterOrRedirectAWalletBallot`](../packages/contracts/test/SecretTally.t.sol): a swapped encrypted choice, a raw-digest signature, another poll (`BadBallotSignature`); a second relayer replaying the input (executor `BadInputHandle`); a ballot after the deadline (`VotingClosed`) |
| F-1 | [`test_inputWithAValidCoprocessorAttestationIsAccepted`](../vendor/fhish/packages/contracts/test/Executor.t.sol) | `test_inputBoundToAnotherUserOrAppIsRejected`, `test_inputSignedByAnotherKeyOrOverAnotherDigestIsRejected` |
| F-2 | [`test_batchSignedWithMlDsa87SettlesAfterTheWindow`](../vendor/fhish/packages/contracts/test/Settlement.t.sol) | `test_postBatchRejectsStrangersWrongKeysBadSignaturesAndBadLeaves` |
| F-3 | `test_runningCountsAreUnreadableThenTheCommitteeRevealsTheResult` (3 counts, rotating signer pairs), [`test_verdictsNeedTwoDistinctCommitteeNodesSigningThatExactRuling`](../vendor/fhish/packages/contracts/test/Settlement.t.sol) | the same verdict test; [`ConfidentialQOR.t.sol`](../vendor/fhish/packages/contracts/test/ConfidentialQOR.t.sol) (`BadNodeSignature`, `NotEnoughSigners`) |
| F-4, F-5 | [`test_registersAKemKeyBoundByAnMlDsaSignature`](../vendor/fhish/packages/contracts/test/SealKeyRegistry.t.sol) | `test_aBindingSignedForSomeoneElseIsRejected`, `test_onQoreChainTheKeyMustBeTheAccountsRegisteredPqcKey` |
| `PQC.sol` guards | [`test_realMlDsa87AcceptsAndRejects`](../vendor/fhish/packages/contracts/test/Pqc.t.sol) | `test_failsLoudlyWhenThePrecompileIsNotActive`, `test_wrongLengthsAreNotValidSignatures` |

Run them with `forge test` in `packages/contracts` (8 Secret Tally tests) and in `vendor/fhish/packages/contracts`.

## On the live chain

The same calls ran against QoreChain's real precompiles on qorechain-diana (EVM chain 9800). Every transaction is
listed in [`deployments/diana.json`](../deployments/diana.json) and [`docs/proof/diana-e2e.json`](proof/diana-e2e.json):

- **ST-1, ST-2:** five `vote` transactions, blocks 11,078,670 to 11,078,686, each from an account whose ML-DSA-87 key
  was registered natively first.
- **F-1:** the five ballots' inputs, attested by the Diana coprocessor.
- **F-3:** three `fulfill` transactions (blocks 11,078,982, 11,078,984 and 11,079,201), each with two node signatures.
- **F-4, F-5:** six `SealKeyRegistry.register` transactions, one per account.

## Limits, stated plainly

- The precompiles are trusted to implement FIPS 204 correctly; the contracts add length checks and fail closed when
  a precompile is missing, but cannot check the verifier itself.
- A wallet ballot needs a relayer because QoreX 0.3.x does not send EVM transactions. The relayer pays gas and can
  refuse to submit a ballot (censorship), but cannot change, redirect or replay it (ST-3).
- The committee is an honest-majority assumption: two colluding nodes can open any count early. See the
  [threat model](THREAT_MODEL.md) for this and the trusted-dealer key ceremony.
