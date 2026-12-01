// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {KalpiPoll} from "./KalpiPoll.sol";
import {FhishExecutor} from "fhish/FhishExecutor.sol";
import {FhishDecryptionOracle} from "fhish/FhishDecryptionOracle.sol";

/// @notice Deprecated source alias. Preserves the signing bytes expected by legacy wallet clients.
contract SecretTally is KalpiPoll {
    constructor(FhishExecutor executor_, FhishDecryptionOracle oracle_) KalpiPoll(executor_, oracle_) {}

    function ballotDigest(uint256 id, bytes32 handle, address voter) public view override returns (bytes32) {
        return keccak256(abi.encode("SECRET_TALLY_BALLOT_V1", block.chainid, address(this), id, handle, voter));
    }

    function walletBallotMessage(uint256 id, bytes32 handle, address voter) public view override returns (bytes memory) {
        return abi.encodePacked("qorechain-msg-v1|", nativeChainId(), "|Secret Tally ballot ", _hex(ballotDigest(id, handle, voter)));
    }
}
