// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IPriceOracle} from "../interfaces/IPriceOracle.sol";

contract MockPriceOracle is IPriceOracle {
    uint8 public override decimals = 8;
    int256 private currentAnswer;
    uint256 private currentUpdatedAt;
    uint80 private currentRound = 1;

    constructor(int256 initialAnswer) {
        currentAnswer = initialAnswer;
        currentUpdatedAt = block.timestamp;
    }

    function update(int256 nextAnswer, uint256 timestamp) external {
        currentRound += 1;
        currentAnswer = nextAnswer;
        currentUpdatedAt = timestamp;
    }

    function latestRoundData()
        external
        view
        returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        )
    {
        return (currentRound, currentAnswer, currentUpdatedAt, currentUpdatedAt, currentRound);
    }
}
