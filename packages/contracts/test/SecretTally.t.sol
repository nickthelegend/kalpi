// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FhishBase} from "fhish-test/utils/FhishBase.sol";
import {Pqc, PqcKeyStatusHarness} from "fhish-test/utils/PqcHarness.sol";
import {FhishDecryptionOracle} from "fhish/FhishDecryptionOracle.sol";
import {FhishCommittee} from "fhish/FhishCommittee.sol";
import {externalEuint64} from "fhish/FHE.sol";
import {SecretTally} from "../src/SecretTally.sol";

contract SecretTallyTest is FhishBase {
    SecretTally tally;
    address organiser = makeAddr("organiser");
    PqcKeyStatusHarness keyStatus = PqcKeyStatusHarness(0x0000000000000000000000000000000000000a02);

    function setUp() public override {
        super.setUp();
        tally = new SecretTally(executor, oracle);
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
        SecretTally.Election memory e = tally.election(id);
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
        vm.expectRevert(abi.encodeWithSelector(SecretTally.AlreadyVoted.selector, id, keccak256(pk)));
        tally.vote(id, externalEuint64.wrap(h), proof, pk, sig);

        // someone else presenting v's key: not their registered key
        (address w, uint256 wSeed) = _voter(2);
        (bytes32 h2, bytes memory proof2) = _input(address(tally), w, keccak256("w"), 5);
        bytes memory vPk = Pqc.pk(seed);
        bytes memory stolen = Pqc.sign(seed, tally.ballotDigest(id, h2, w));
        vm.prank(w);
        vm.expectRevert(abi.encodeWithSelector(SecretTally.NotYourChainKey.selector, w));
        tally.vote(id, externalEuint64.wrap(h2), proof2, vPk, stolen);

        // the right key but a signature over another ballot
        bytes memory wPk = Pqc.pk(wSeed);
        bytes memory wrongSig = Pqc.sign(wSeed, keccak256("other ballot"));
        vm.prank(w);
        vm.expectRevert(SecretTally.BadBallotSignature.selector);
        tally.vote(id, externalEuint64.wrap(h2), proof2, wPk, wrongSig);

        // no registered post-quantum key at all
        address nobody = makeAddr("nobody");
        (bytes32 h3, bytes memory proof3) = _input(address(tally), nobody, keccak256("n"), 5);
        bytes memory nPk = Pqc.pk(7);
        bytes memory nSig = Pqc.sign(7, tally.ballotDigest(id, h3, nobody));
        vm.prank(nobody);
        vm.expectRevert(abi.encodeWithSelector(SecretTally.NotYourChainKey.selector, nobody));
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
        vm.expectRevert(abi.encodeWithSelector(SecretTally.VotingOpen.selector, id));
        tally.close(id);
        vm.roll(block.number + 20);
        (address v, uint256 seed) = _voter(5);
        (bytes32 h, bytes memory proof) = _input(address(tally), v, keccak256("late"), 5);
        bytes memory sig = Pqc.sign(seed, tally.ballotDigest(id, h, v));
        bytes memory pk = Pqc.pk(seed);
        vm.prank(v);
        vm.expectRevert(abi.encodeWithSelector(SecretTally.VotingClosed.selector, id));
        tally.vote(id, externalEuint64.wrap(h), proof, pk, sig);
        tally.close(id);
        vm.expectRevert(abi.encodeWithSelector(SecretTally.AlreadyClosed.selector, id));
        tally.close(id);
    }

    function test_onlyTheOracleWritesCountsAndOptionsAreBounded() public {
        vm.expectRevert();
        tally.onCount(0, 1);
        vm.expectRevert(SecretTally.BadOptions.selector);
        tally.createElection("x", new string[](1), 10);
        vm.expectRevert(SecretTally.BadOptions.selector);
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
}
