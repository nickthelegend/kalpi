// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE, euint64, ebool, externalEuint64} from "fhish/FHE.sol";
import {FhishApp} from "fhish/FhishApp.sol";
import {FhishExecutor} from "fhish/FhishExecutor.sol";
import {FhishDecryptionOracle} from "fhish/FhishDecryptionOracle.sol";
import {PQC} from "fhish/lib/PQC.sol";

/// Kalpi polls use Fhish encrypted tallies and the voter's registered ML-DSA-87 key.
/// At creation the organiser chooses whether closing releases every count or just the winning index.
contract KalpiPoll is FhishApp {
    struct Election {
        address organiser;
        string title;
        uint8 options;
        uint64 closesAt;
        uint64 ballots;
        bool closed;
        uint8 pending;
        bool finalised;
    }

    mapping(uint256 => Election) internal _elections;
    mapping(uint256 => string[]) internal _labels;
    mapping(uint256 => bytes32[]) internal _tallies;
    mapping(uint256 => bytes32[]) internal _optionConst;
    mapping(uint256 => uint64[]) internal _results;
    mapping(uint256 => bytes32) internal _one;
    mapping(uint256 => bytes32) internal _zero;
    mapping(uint256 => mapping(bytes32 => bool)) public voted; // election => ML-DSA key hash
    mapping(uint256 => mapping(address => bytes32)) public ballotOf; // election => voter => their encrypted choice
    mapping(uint256 => uint256) internal _requestElection;
    mapping(uint256 => uint8) internal _requestOption;
    uint256 public electionCount;
    mapping(uint256 => bool) public winnerOnly;
    mapping(uint256 => uint8) private _winner;

    event WinnerOnlyElection(uint256 indexed id);
    event WinnerRevealed(uint256 indexed id, uint8 winner, uint256 indexed requestId);
    event PeekRefused(uint256 indexed id, address indexed caller, uint8 option, bytes32 handle);

    error BadOption();
    error UnexpectedOracleResponse();
    error WinnerUnavailable();

    event ElectionCreated(uint256 indexed id, address indexed organiser, string title, uint8 options, uint64 closesAt);
    event BallotCast(uint256 indexed id, address indexed voter, bytes32 nullifier, bytes32 ballot);
    event Closed(uint256 indexed id, uint64 ballots);
    event Counted(uint256 indexed id, uint8 option, uint64 votes, uint256 requestId);
    event Finalised(uint256 indexed id, uint64[] results);

    error BadOptions();
    error VotingClosed(uint256 id);
    error VotingOpen(uint256 id);
    error AlreadyClosed(uint256 id);
    error NotYourChainKey(address voter);
    error AlreadyVoted(uint256 id, bytes32 nullifier);
    error BadBallotSignature();
    error UnknownElection(uint256 id);

    constructor(FhishExecutor executor_, FhishDecryptionOracle oracle_) FhishApp(executor_, oracle_) {}

    function createElection(string calldata title, string[] calldata labels, uint64 durationBlocks) external returns (uint256 id) {
        return _createElection(title, labels, durationBlocks);
    }

    function createWinnerOnlyElection(string calldata title, string[] calldata labels, uint64 durationBlocks) external returns (uint256 id) {
        id = _createElection(title, labels, durationBlocks);
        winnerOnly[id] = true;
        emit WinnerOnlyElection(id);
    }

    function _createElection(string calldata title, string[] calldata labels, uint64 durationBlocks) internal returns (uint256 id) {
        if (labels.length < 2 || labels.length > 8) revert BadOptions();
        uint8 options = uint8(labels.length);
        id = ++electionCount;
        uint64 closesAt = uint64(block.number) + durationBlocks;
        _elections[id] = Election(msg.sender, title, options, closesAt, 0, false, 0, false);
        euint64 zero = FHE.asEuint64(0);
        euint64 one = FHE.asEuint64(1);
        FHE.allowThis(zero);
        FHE.allowThis(one);
        _zero[id] = FHE.toBytes32(zero);
        _one[id] = FHE.toBytes32(one);
        for (uint8 i = 0; i < options; i++) {
            euint64 c = FHE.asEuint64(i);
            FHE.allowThis(c);
            _optionConst[id].push(FHE.toBytes32(c));
            _tallies[id].push(FHE.toBytes32(zero));
        }
        for (uint8 i = 0; i < options; i++) {
            _labels[id].push(labels[i]);
        }
        emit ElectionCreated(id, msg.sender, title, options, closesAt);
    }

    function ballotDigest(uint256 id, bytes32 inputHandle, address voter) public view virtual returns (bytes32) {
        return keccak256(abi.encode("KALPI_BALLOT_V1", block.chainid, address(this), id, inputHandle, voter));
    }

    function vote(
        uint256 id,
        externalEuint64 choice,
        bytes calldata inputProof,
        bytes calldata mldsaPublicKey,
        bytes calldata ballotSignature
    ) external {
        _checkVoter(id, msg.sender, mldsaPublicKey);
        if (!PQC.verifyDigest(mldsaPublicKey, ballotSignature, ballotDigest(id, externalEuint64.unwrap(choice), msg.sender))) {
            revert BadBallotSignature();
        }
        _cast(id, msg.sender, choice, inputProof, mldsaPublicKey);
    }

    /// The exact bytes a QoreX wallet's ML-DSA-87 key signs for this ballot with signArbitrary:
    /// QoreSign's message domain "qorechain-msg-v1|" + native chain id + "|" + the text the wallet shows,
    /// "Kalpi ballot 0x<ballotDigest>". The digest binds chain, contract, poll, encrypted input and voter.
    function walletBallotMessage(uint256 id, bytes32 inputHandle, address voter) public view virtual returns (bytes memory) {
        return abi.encodePacked("qorechain-msg-v1|", nativeChainId(), "|", "Kalpi ballot ", _hex(ballotDigest(id, inputHandle, voter)));
    }

    /// QoreChain's native chain id for the QoreSign message domain, from the EVM chain id.
    function nativeChainId() public view returns (string memory) {
        if (block.chainid == 9800) return "qorechain-diana";
        if (block.chainid == 9801) return "qorechain-vladi";
        return "qorechain-local";
    }

    /// A ballot signed in the voter's own QoreX wallet and submitted by anyone. QoreX signs messages with the account's
    /// registered ML-DSA-87 key but cannot send EVM transactions yet, so a relayer pays for this call. The voter's key
    /// (pqcKeyStatus) and signature (pqcVerify over walletBallotMessage) are checked exactly as in vote(); the encrypted
    /// input is attested to the relayer (msg.sender), and the signature binds that exact input handle, so a relayer can
    /// neither change the choice nor replay the ballot for another voter, poll or chain.
    function voteSigned(
        uint256 id,
        address voter,
        externalEuint64 choice,
        bytes calldata inputProof,
        bytes calldata mldsaPublicKey,
        bytes calldata walletSignature
    ) external {
        _checkVoter(id, voter, mldsaPublicKey);
        if (!PQC.verify(mldsaPublicKey, walletSignature, walletBallotMessage(id, externalEuint64.unwrap(choice), voter))) {
            revert BadBallotSignature();
        }
        _cast(id, voter, choice, inputProof, mldsaPublicKey);
    }

    /// One ballot per registered ML-DSA-87 key: the voter's registered, possession-proven key must be the one presented.
    function _checkVoter(uint256 id, address voter, bytes calldata mldsaPublicKey) internal view {
        Election storage e = _elections[id];
        if (e.organiser == address(0)) revert UnknownElection(id);
        if (block.number >= e.closesAt) revert VotingClosed(id);
        (bool registered, uint8 alg, bytes memory pk, bool proven) = PQC.keyStatus(voter);
        if (!registered || alg != 1 || !proven || keccak256(pk) != keccak256(mldsaPublicKey)) revert NotYourChainKey(voter);
        bytes32 nullifier = keccak256(mldsaPublicKey);
        if (voted[id][nullifier]) revert AlreadyVoted(id, nullifier);
    }

    function _cast(uint256 id, address voter, externalEuint64 choice, bytes calldata inputProof, bytes calldata mldsaPublicKey) internal {
        Election storage e = _elections[id];
        bytes32 nullifier = keccak256(mldsaPublicKey);
        voted[id][nullifier] = true;

        euint64 c = FHE.fromExternal(choice, inputProof);
        euint64 one = euint64.wrap(_one[id]);
        euint64 zero = euint64.wrap(_zero[id]);
        bytes32[] storage t = _tallies[id];
        for (uint8 i = 0; i < e.options; i++) {
            ebool hit = FHE.eq(c, euint64.wrap(_optionConst[id][i]));
            euint64 next = FHE.add(euint64.wrap(t[i]), FHE.select(hit, one, zero));
            FHE.allowThis(next);
            t[i] = FHE.toBytes32(next);
        }
        FHE.allow(c, voter); // the voter's receipt: only they may decrypt their own ballot
        ballotOf[id][voter] = FHE.toBytes32(c);
        e.ballots++;
        emit BallotCast(id, voter, nullifier, FHE.toBytes32(c));
    }

    function _hex(bytes32 b) internal pure returns (bytes memory s) {
        bytes16 digits = "0123456789abcdef";
        s = new bytes(66);
        s[0] = "0";
        s[1] = "x";
        for (uint256 i = 0; i < 32; i++) {
            s[2 + 2 * i] = digits[uint8(b[i]) >> 4];
            s[3 + 2 * i] = digits[uint8(b[i]) & 0x0f];
        }
    }

    /// Record a mined attempt to open a running count. The deployed oracle reverts without emitting a log.
    /// Accept only its exact public-decryption denial for this poll's current handle.
    function requestRunningCount(uint256 id, uint8 option) external {
        Election storage e = _elections[id];
        if (e.organiser == address(0)) revert UnknownElection(id);
        if (block.number >= e.closesAt) revert VotingClosed(id);
        if (option >= e.options) revert BadOption();
        bytes32 handle = _tallies[id][option];
        try oracle.requestDecryption(handle, bytes4(0)) returns (uint256) {
            revert UnexpectedOracleResponse();
        } catch (bytes memory reason) {
            if (keccak256(reason) != keccak256(abi.encodeWithSelector(
                FhishDecryptionOracle.NotPubliclyDecryptable.selector, handle
            ))) revert UnexpectedOracleResponse();
            emit PeekRefused(id, msg.sender, option, handle);
        }
    }

    /// Anyone can close an expired poll. Only the outputs selected at creation become public.
    function close(uint256 id) external {
        Election storage e = _elections[id];
        if (e.organiser == address(0)) revert UnknownElection(id);
        if (block.number < e.closesAt) revert VotingOpen(id);
        if (e.closed) revert AlreadyClosed(id);
        e.closed = true;
        emit Closed(id, e.ballots);
        if (winnerOnly[id]) {
            e.pending = 1;
            euint64 best = euint64.wrap(_tallies[id][0]);
            euint64 index = euint64.wrap(_optionConst[id][0]);
            for (uint8 i = 1; i < e.options; i++) {
                euint64 candidate = euint64.wrap(_tallies[id][i]);
                // Keep the incumbent on equality: the lowest index wins all ties, including zero turnout.
                index = FHE.select(FHE.le(candidate, best), index, euint64.wrap(_optionConst[id][i]));
                if (i + 1 < e.options) best = FHE.max(candidate, best);
            }
            FHE.makePubliclyDecryptable(index);
            uint256 req = oracle.requestDecryption(FHE.toBytes32(index), this.onWinner.selector);
            _requestElection[req] = id;
            return;
        }
        e.pending = e.options;
        for (uint8 i = 0; i < e.options; i++) {
            bytes32 t = _tallies[id][i];
            FHE.makePubliclyDecryptable(euint64.wrap(t));
            uint256 req = oracle.requestDecryption(t, this.onCount.selector);
            _requestElection[req] = id;
            _requestOption[req] = i;
            _results[id].push(0);
        }
    }

    function onWinner(uint256 requestId, uint64 index) external onlyOracle {
        uint256 id = _requestElection[requestId];
        Election storage e = _elections[id];
        if (!winnerOnly[id] || e.pending != 1 || index >= e.options) revert UnexpectedOracleResponse();
        _winner[id] = uint8(index);
        e.pending = 0;
        e.finalised = true;
        emit WinnerRevealed(id, uint8(index), requestId);
    }

    function winner(uint256 id) external view returns (uint8) {
        if (!winnerOnly[id] || !_elections[id].finalised) revert WinnerUnavailable();
        return _winner[id];
    }

    function onCount(uint256 requestId, uint64 votes) external onlyOracle {
        uint256 id = _requestElection[requestId];
        uint8 option = _requestOption[requestId];
        Election storage e = _elections[id];
        _results[id][option] = votes;
        e.pending--;
        emit Counted(id, option, votes, requestId);
        if (e.pending == 0) {
            e.finalised = true;
            emit Finalised(id, _results[id]);
        }
    }

    function election(uint256 id) external view returns (Election memory) {
        return _elections[id];
    }

    function labels(uint256 id) external view returns (string[] memory) {
        return _labels[id];
    }

    function tallies(uint256 id) external view returns (bytes32[] memory) {
        return _tallies[id];
    }

    function results(uint256 id) external view returns (uint64[] memory) {
        return _results[id];
    }
}
