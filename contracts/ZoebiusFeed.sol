// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IZoebiusRounds} from "./interfaces/IZoebiusRounds.sol";

contract ZoebiusFeed {
    uint256 public constant LOOKBACK = 8;
    uint8 public constant decimals = 4;
    uint256 public constant version = 1;
    string public constant description = "Zoebius P(HBAR/USD up over the next round horizon)";

    IZoebiusRounds public immutable rounds;

    error NoDecision();

    constructor(IZoebiusRounds rounds_) {
        rounds = rounds_;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        uint256 id = rounds.roundCount();
        uint256 oldest = id > LOOKBACK ? id - LOOKBACK : 0;
        for (; id > oldest; id--) {
            if (rounds.blendOf(id).finalBps > 0) return _answer(id);
        }
        revert NoDecision();
    }

    function getRoundData(uint80 roundId) external view returns (uint80, int256, uint256, uint256, uint80) {
        if (rounds.blendOf(roundId).finalBps == 0) revert NoDecision();
        return _answer(roundId);
    }

    function _answer(uint256 id) private view returns (uint80, int256, uint256, uint256, uint80) {
        uint256 at = rounds.decideAt(id);
        return (uint80(id), int256(rounds.blendOf(id).finalBps), at, at, uint80(id));
    }
}
