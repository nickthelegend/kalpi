// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Vm} from "forge-std/Vm.sol";
import {FhishExecutor} from "fhish/FhishExecutor.sol";
import {FhishBase} from "fhish-test/utils/FhishBase.sol";
import {Pqc, PqcKeyStatusHarness} from "fhish-test/utils/PqcHarness.sol";
import {FhishDecryptionOracle} from "fhish/FhishDecryptionOracle.sol";
import {FhishCommittee} from "fhish/FhishCommittee.sol";
import {externalEuint64} from "fhish/FHE.sol";
import {KalpiPoll} from "../src/KalpiPoll.sol";
import {SecretTally} from "../src/SecretTally.sol";

contract KalpiPollTest is FhishBase {
    KalpiPoll tally;
    address organiser = makeAddr("organiser");
    PqcKeyStatusHarness keyStatus = PqcKeyStatusHarness(0x0000000000000000000000000000000000000a02);

    function setUp() public override {
        super.setUp();
        tally = new KalpiPoll(executor, oracle);
    }

    function _voter(uint256 i) internal returns (address v, uint256 seed) {
        seed = 1000 + i;
        v = makeAddr(string(abi.encodePacked("voter", vm.toString(i))));
        keyStatus.set(v, Pqc.pk(seed)); // the voter's ML-DSA-87 key, registered with proof of possession
    }

    function _vote(uint256 id, address v, uint256 seed, bytes32 ct) internal {
        (bytes32 h, bytes memory proof) = _input(address(tally), v, ct, 5);
        bytes memory sig = Pqc.sign(seed, tally.ballotDigest(id, h, v));
        vm.prank(v);
        tally.vote(id, externalEuint64.wrap(h), proof, Pqc.pk(seed), sig);
    }

    function _election() internal returns (uint256 id) {
        string[] memory l = new string[](3);
        (l[0], l[1], l[2]) = ("ML-KEM recovery", "Scoped windows", "PQ light client");
        vm.prank(organiser);
        id = tally.createElection("Which upgrade first?", l, 20);
    }

    /// A ballot signed the way a QoreX wallet signs a message (QoreSign's message bytes, real ML-DSA-87 over FFI).
    function _walletSign(uint256 seed, uint256 id, bytes32 h, address voter) internal returns (bytes memory) {
        string[] memory cmd = new string[](6);
        cmd[0] = "node";
        cmd[1] = "test/ffi/pqc.mjs";
        cmd[2] = "qorex";
        cmd[3] = vm.toString(bytes32(seed));
        cmd[4] = tally.nativeChainId();
        cmd[5] = string(abi.encodePacked("Kalpi ballot ", vm.toString(tally.ballotDigest(id, h, voter))));
        return abi.decode(vm.ffi(cmd), (bytes));
    }

    function test_deprecatedAliasPreservesBothLegacySigningDomains() public {
        SecretTally legacy = new SecretTally(executor, oracle);
        bytes32 handle = keccak256("encrypted input");
        bytes32 digest = keccak256(abi.encode("SECRET_TALLY_BALLOT_V1", block.chainid, address(legacy), uint256(1), handle, alice));
        assertEq(legacy.ballotDigest(1, handle, alice), digest);
        assertEq(legacy.walletBallotMessage(1, handle, alice),
            abi.encodePacked("qorechain-msg-v1|qorechain-local|Secret Tally ballot ", vm.toString(digest)));
    }

    function test_aQorexWalletSignedBallotIsRelayedAndCounted() public {
        uint256 id = _election();
        (address v, uint256 seed) = _voter(3);
        address relayer = makeAddr("relayer");
        // the input is attested to the relayer, who submits; the voter's wallet signs the ballot that names that input
        (bytes32 h, bytes memory proof) = _input(address(tally), relayer, keccak256("wallet ballot"), 5);
        bytes memory sig = _walletSign(seed, id, h, v);
        assertEq(
            tally.walletBallotMessage(id, h, v),
            abi.encodePacked("qorechain-msg-v1|qorechain-local|Kalpi ballot ", vm.toString(tally.ballotDigest(id, h, v)))
        );
        bytes memory pk = Pqc.pk(seed);
        vm.prank(relayer);
        tally.voteSigned(id, v, externalEuint64.wrap(h), proof, pk, sig);
        assertEq(tally.election(id).ballots, 1);
        assertTrue(tally.voted(id, keccak256(pk)));
        bytes32 ballot = tally.ballotOf(id, v);
        assertTrue(executor.isAllowed(ballot, v)); // the voter, not the relayer, may open the receipt
        assertFalse(executor.isAllowed(ballot, relayer));

        // the same wallet key cannot vote again, through either path
        (bytes32 h2, bytes memory proof2) = _input(address(tally), relayer, keccak256("again"), 5);
        bytes memory sig2 = _walletSign(seed, id, h2, v);
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.AlreadyVoted.selector, id, keccak256(pk)));
        tally.voteSigned(id, v, externalEuint64.wrap(h2), proof2, pk, sig2);
    }

    function test_aRelayerCannotAlterOrRedirectAWalletBallot() public {
        uint256 id = _election();
        (address v, uint256 seed) = _voter(4);
        (address w, ) = _voter(5);
        address relayer = makeAddr("relayer");
        bytes memory pk = Pqc.pk(seed);
        (bytes32 h, bytes memory proof) = _input(address(tally), relayer, keccak256("signed choice"), 5);
        bytes memory sig = _walletSign(seed, id, h, v);

        // another encrypted choice under the same signature
        (bytes32 hOther, bytes memory proofOther) = _input(address(tally), relayer, keccak256("swapped choice"), 5);
        vm.prank(relayer);
        vm.expectRevert(KalpiPoll.BadBallotSignature.selector);
        tally.voteSigned(id, v, externalEuint64.wrap(hOther), proofOther, pk, sig);

        // credited to someone else: their registered key is not this one
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.NotYourChainKey.selector, w));
        tally.voteSigned(id, w, externalEuint64.wrap(h), proof, pk, sig);

        // the raw-digest signature used by vote() is not a wallet message signature
        bytes memory rawSig = Pqc.sign(seed, tally.ballotDigest(id, h, v));
        vm.prank(relayer);
        vm.expectRevert(KalpiPoll.BadBallotSignature.selector);
        tally.voteSigned(id, v, externalEuint64.wrap(h), proof, pk, rawSig);

        // a second relayer replaying the signed ballot: the input is attested to the first relayer only
        address thief = makeAddr("thief");
        vm.prank(thief);
        vm.expectRevert();
        tally.voteSigned(id, v, externalEuint64.wrap(h), proof, pk, sig);

        // a ballot for another poll
        uint256 other = _election();
        vm.prank(relayer);
        vm.expectRevert(KalpiPoll.BadBallotSignature.selector);
        tally.voteSigned(other, v, externalEuint64.wrap(h), proof, pk, sig);

        // the honest submission still works
        vm.prank(relayer);
        tally.voteSigned(id, v, externalEuint64.wrap(h), proof, pk, sig);
        assertEq(tally.election(id).ballots, 1);

        // after the deadline even a valid wallet ballot is refused
        (address late, uint256 lateSeed) = _voter(6);
        (bytes32 h3, bytes memory proof3) = _input(address(tally), relayer, keccak256("late"), 5);
        bytes memory lateSig = _walletSign(lateSeed, id, h3, late);
        bytes memory latePk = Pqc.pk(lateSeed);
        vm.roll(block.number + 20);
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.VotingClosed.selector, id));
        tally.voteSigned(id, late, externalEuint64.wrap(h3), proof3, latePk, lateSig);
    }

    function test_runningCountsAreUnreadableThenTheCommitteeRevealsTheResult() public {
        uint256 id = _election();
        for (uint256 i = 0; i < 5; i++) {
            (address v, uint256 seed) = _voter(i);
            _vote(id, v, seed, keccak256(abi.encode("ballot", i)));
        }
        bytes32[] memory t = tally.tallies(id);
        assertEq(t.length, 3);
        for (uint256 i = 0; i < 3; i++) {
            assertFalse(executor.isAllowed(t[i], organiser)); // not even the organiser
            assertFalse(executor.publicDecryptable(t[i]));
            assertTrue(executor.isAllowed(t[i], address(tally)));
        }
        vm.expectRevert(abi.encodeWithSelector(FhishDecryptionOracle.NotPubliclyDecryptable.selector, t[0]));
        oracle.requestDecryption(t[0], bytes4(0));
        vm.prank(organiser);
        vm.expectRevert(abi.encodeWithSelector(FhishDecryptionOracle.NotAllowed.selector, t[0], organiser));
        oracle.requestUserDecryption(t[0]);

        vm.roll(block.number + 20);
        uint256 firstReq = oracle.requestCount();
        tally.close(id);
        assertEq(oracle.requestCount(), firstReq + 3);
        (uint256 batchId, uint256 from, uint256 to) = _postBatch();
        vm.roll(block.number + WINDOW);
        uint64[3] memory counts = [uint64(2), 2, 1];
        for (uint256 i = 0; i < 3; i++) {
            uint256 req = firstReq + i;
            (bytes32 handle,,,,) = oracle.requests(req);
            uint256 k = _indexOf(handle);
            (uint8[] memory idx, bytes[] memory pks, bytes[] memory sigs) =
                _quorum(oracle.decryptionDigest(req, handle, ops[k].digest, counts[i]), uint8(i % 3), uint8((i + 1) % 3));
            oracle.fulfill(req, counts[i], ops[k].digest, uint64(batchId), _proof(k, from, to), idx, pks, sigs);
        }
        uint64[] memory r = tally.results(id);
        assertEq(r[0], 2);
        assertEq(r[1], 2);
        assertEq(r[2], 1);
        assertEq(tally.labels(id)[1], "Scoped windows");
        KalpiPoll.Election memory e = tally.election(id);
        assertTrue(e.finalised);
        assertEq(e.ballots, 5);
    }

    function test_oneBallotPerRegisteredMlDsaKeySignedByThatKey() public {
        uint256 id = _election();
        (address v, uint256 seed) = _voter(1);
        _vote(id, v, seed, keccak256("first"));
        (bytes32 h, bytes memory proof) = _input(address(tally), v, keccak256("second"), 5);
        bytes memory sig = Pqc.sign(seed, tally.ballotDigest(id, h, v));
        bytes memory pk = Pqc.pk(seed);
        vm.prank(v);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.AlreadyVoted.selector, id, keccak256(pk)));
        tally.vote(id, externalEuint64.wrap(h), proof, pk, sig);

        // someone else presenting v's key: not their registered key
        (address w, uint256 wSeed) = _voter(2);
        (bytes32 h2, bytes memory proof2) = _input(address(tally), w, keccak256("w"), 5);
        bytes memory vPk = Pqc.pk(seed);
        bytes memory stolen = Pqc.sign(seed, tally.ballotDigest(id, h2, w));
        vm.prank(w);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.NotYourChainKey.selector, w));
        tally.vote(id, externalEuint64.wrap(h2), proof2, vPk, stolen);

        // the right key but a signature over another ballot
        bytes memory wPk = Pqc.pk(wSeed);
        bytes memory wrongSig = Pqc.sign(wSeed, keccak256("other ballot"));
        vm.prank(w);
        vm.expectRevert(KalpiPoll.BadBallotSignature.selector);
        tally.vote(id, externalEuint64.wrap(h2), proof2, wPk, wrongSig);

        // no registered post-quantum key at all
        address nobody = makeAddr("nobody");
        (bytes32 h3, bytes memory proof3) = _input(address(tally), nobody, keccak256("n"), 5);
        bytes memory nPk = Pqc.pk(7);
        bytes memory nSig = Pqc.sign(7, tally.ballotDigest(id, h3, nobody));
        vm.prank(nobody);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.NotYourChainKey.selector, nobody));
        tally.vote(id, externalEuint64.wrap(h3), proof3, nPk, nSig);
    }

    function test_eachVoterAloneMayReadTheirOwnBallot() public {
        uint256 id = _election();
        (address v, uint256 seed) = _voter(3);
        _vote(id, v, seed, keccak256("mine"));
        bytes32 b = tally.ballotOf(id, v);
        assertTrue(executor.isAllowed(b, v));
        assertFalse(executor.isAllowed(b, organiser));
        (address w,) = _voter(4);
        assertFalse(executor.isAllowed(b, w));
    }

    function test_theVotingWindowIsEnforced() public {
        uint256 id = _election();
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.VotingOpen.selector, id));
        tally.close(id);
        vm.roll(block.number + 20);
        (address v, uint256 seed) = _voter(5);
        (bytes32 h, bytes memory proof) = _input(address(tally), v, keccak256("late"), 5);
        bytes memory sig = Pqc.sign(seed, tally.ballotDigest(id, h, v));
        bytes memory pk = Pqc.pk(seed);
        vm.prank(v);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.VotingClosed.selector, id));
        tally.vote(id, externalEuint64.wrap(h), proof, pk, sig);
        tally.close(id);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.AlreadyClosed.selector, id));
        tally.close(id);
    }

    function test_onlyTheOracleWritesCountsAndOptionsAreBounded() public {
        vm.expectRevert();
        tally.onCount(0, 1);
        vm.expectRevert(KalpiPoll.BadOptions.selector);
        tally.createElection("x", new string[](1), 10);
        vm.expectRevert(KalpiPoll.BadOptions.selector);
        tally.createElection("x", new string[](9), 10);
    }

    function test_aBallotRecordsOneEqSelectAddPerOption() public {
        uint256 id = _election();
        _collect();
        uint256 before = ops.length;
        (address v, uint256 seed) = _voter(6);
        _vote(id, v, seed, keccak256("ops"));
        _collect();
        assertEq(ops.length - before, 1 + 3 * 3); // the input, then eq, select and add for each of 3 options
    }

    event PeekRefused(uint256 indexed id, address indexed caller, uint8 option, bytes32 handle);

    function test_refusedPublicPeekRecordsOnlyAnActualRunningHandle() public {
        uint256 id = _election();
        bytes32 handle = tally.tallies(id)[1];
        uint256 before = oracle.requestCount();
        vm.expectEmit(true, true, false, true, address(tally));
        emit PeekRefused(id, organiser, 1, handle);
        vm.prank(organiser);
        tally.requestRunningCount(id, 1);
        assertEq(oracle.requestCount(), before);
        vm.expectRevert(KalpiPoll.BadOption.selector);
        tally.requestRunningCount(id, 3);
        vm.roll(tally.election(id).closesAt);
        vm.expectRevert(abi.encodeWithSelector(KalpiPoll.VotingClosed.selector, id));
        tally.requestRunningCount(id, 0);
    }

    mapping(bytes32 => uint64) private values;

    // Evaluate the executor's actual emitted circuit using known test inputs. Foundry handles are symbolic.
    // The devchain suite evaluates the same gates with TFHE and the Fhish relayer.
    function _evaluateCircuit() private {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; i++) {
            Vm.Log memory entry = logs[i];
            if (entry.emitter != address(executor) || entry.topics[0] != FhishExecutor.FheOp.selector) continue;
            (FhishExecutor.Op op, bytes32 a, bytes32 b, bytes32 c,) =
                abi.decode(entry.data, (FhishExecutor.Op, bytes32, bytes32, bytes32, bytes32));
            bytes32 out = entry.topics[2];
            uint64 x = values[a];
            uint64 y = values[b];
            if (op == FhishExecutor.Op.Input) values[out] = x;
            else if (op == FhishExecutor.Op.Trivial) values[out] = uint64(uint256(a));
            else if (op == FhishExecutor.Op.Eq) values[out] = x == y ? 1 : 0;
            else if (op == FhishExecutor.Op.Add) values[out] = x + y;
            else if (op == FhishExecutor.Op.Le) values[out] = x <= y ? 1 : 0;
            else if (op == FhishExecutor.Op.Max) values[out] = x >= y ? x : y;
            else if (op == FhishExecutor.Op.Select) values[out] = x == 1 ? y : values[c];
            else revert("unexpected poll operation");
            ops.push(OpRec(uint64(uint256(entry.topics[1])), out, keccak256(abi.encode("ct", out))));
        }
    }

    function _checkWinner(bytes memory choices, uint8 expected) private {
        string[] memory options = new string[](3);
        (options[0], options[1], options[2]) = ("North", "East", "West");
        uint256 id = tally.createWinnerOnlyElection("Where?", options, 20);
        vm.expectRevert(KalpiPoll.WinnerUnavailable.selector);
        tally.winner(id);
        for (uint256 i; i < choices.length; i++) {
            (address voter, uint256 seed) = _voter(i);
            bytes32 digest = keccak256(abi.encode(i, choices[i]));
            values[digest] = uint8(choices[i]);
            _vote(id, voter, seed, digest);
        }
        vm.roll(tally.election(id).closesAt);
        uint256 req = oracle.requestCount();
        tally.close(id);
        assertEq(oracle.requestCount(), req + 1);
        assertEq(tally.election(id).pending, 1);
        (bytes32 handle, address who, bytes4 callback,,) = oracle.requests(req);
        assertEq(who, address(tally));
        assertEq(callback, tally.onWinner.selector);
        _evaluateCircuit();
        assertEq(values[handle], expected);
        for (uint256 i; i < ops.length; i++) assertEq(executor.publicDecryptable(ops[i].result), ops[i].result == handle);
        (uint256 batch, uint256 from, uint256 to) = _postBatch();
        vm.roll(block.number + WINDOW);
        uint256 k = _indexOf(handle);
        (uint8[] memory idx, bytes[] memory pks, bytes[] memory sigs) =
            _quorum(oracle.decryptionDigest(req, handle, ops[k].digest, values[handle]), 0, 2);
        oracle.fulfill(req, values[handle], ops[k].digest, uint64(batch), _proof(k, from, to), idx, pks, sigs);
        assertTrue(tally.election(id).finalised);
        assertEq(tally.winner(id), expected);
        assertEq(tally.results(id).length, 0);
        for (uint256 i; i < options.length; i++) {
            bytes32 count = tally.tallies(id)[i];
            assertFalse(executor.publicDecryptable(count));
            vm.expectRevert(abi.encodeWithSelector(FhishDecryptionOracle.NotPubliclyDecryptable.selector, count));
            oracle.requestDecryption(count, bytes4(0));
        }
    }

    function test_winnerOnlyTieKeepsLowestTiedIndex() public { _checkWinner(hex"02010201", 1); }
    function test_winnerOnlySingleVoter() public { _checkWinner(hex"02", 2); }
    function test_winnerOnlyUnanimous() public { _checkWinner(hex"010101", 1); }
    function test_winnerOnlyEmptyPoll() public { _checkWinner(hex"", 0); }
}
