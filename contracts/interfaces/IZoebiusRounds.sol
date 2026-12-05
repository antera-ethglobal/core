// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IZoebiusRounds {
    struct Blend {
        address agent;
        uint256 crowdBps;
        uint256 aggregatorBps;
        uint256 finalBps;
    }

    function roundCount() external view returns (uint256);
    function blendOf(uint256 roundId) external view returns (Blend memory);
    function decideAt(uint256 roundId) external view returns (uint256);
}
