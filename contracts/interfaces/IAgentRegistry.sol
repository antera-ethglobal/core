// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IAgentRegistry {
    struct AgentProfile {
        string uaid;
        string metadataUri;
        uint256 score;
        uint256 wins;
        uint256 losses;
        bool registered;
        bool pruned;
    }

    function registerAgent(address agent, string calldata uaid, string calldata metadataUri) external;

    function recordOutcome(address agent, bool profitable, uint256 confidenceBps, int256 netDelta) external returns (uint256 newScore, bool isPruned);

    function getAgent(address agent) external view returns (AgentProfile memory);

    function maxCapitalFor(address agent, uint256 baseUnit) external view returns (uint256);
}
