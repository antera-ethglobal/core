// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IAgentRegistry} from "./interfaces/IAgentRegistry.sol";

contract AgentRegistry is IAgentRegistry {
    uint256 public constant INITIAL_SCORE = 500;
    uint256 public constant MAX_SCORE = 1_000;
    uint256 public constant BPS = 10_000;

    address public immutable owner;
    uint256 public immutable pruneThreshold;
    mapping(address => bool) public authorizedReporters;
    mapping(address => AgentProfile) private profiles;
    address[] private agentList;

    event AgentRegistered(address indexed agent, string uaid, string metadataUri, uint256 initialScore);
    event OutcomeRecorded(address indexed agent, bool profitable, uint256 confidenceBps, uint256 newScore, int256 netDelta);
    event AgentPruned(address indexed agent, uint256 finalScore);
    event ReporterUpdated(address indexed reporter, bool allowed);

    error Unauthorized();
    error AlreadyRegistered();
    error AgentNotActive();
    error InvalidConfidence();

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier onlyReporter() {
        if (!authorizedReporters[msg.sender] && msg.sender != owner) revert Unauthorized();
        _;
    }

    constructor(uint256 pruneThreshold_) {
        owner = msg.sender;
        pruneThreshold = pruneThreshold_;
    }

    function setReporter(address reporter, bool allowed) external onlyOwner {
        authorizedReporters[reporter] = allowed;
        emit ReporterUpdated(reporter, allowed);
    }

    function registerAgent(address agent, string calldata uaid, string calldata metadataUri) external {
        if (msg.sender != owner && msg.sender != agent && !authorizedReporters[msg.sender]) revert Unauthorized();
        if (profiles[agent].registered) revert AlreadyRegistered();
        profiles[agent] = AgentProfile({
            uaid: uaid,
            metadataUri: metadataUri,
            score: INITIAL_SCORE,
            wins: 0,
            losses: 0,
            registered: true,
            pruned: false
        });
        agentList.push(agent);
        emit AgentRegistered(agent, uaid, metadataUri, INITIAL_SCORE);
    }

    function recordOutcome(
        address agent,
        bool profitable,
        uint256 confidenceBps,
        int256 netDelta
    ) external onlyReporter returns (uint256 newScore, bool isPruned) {
        AgentProfile storage profile = profiles[agent];
        if (!profile.registered || profile.pruned) revert AgentNotActive();
        if (confidenceBps < 5_000 || confidenceBps > 9_900) revert InvalidConfidence();

        uint256 current = profile.score;
        if (profitable) {
            uint256 gain = 45 + (confidenceBps * 75) / BPS;
            newScore = current + gain > MAX_SCORE ? MAX_SCORE : current + gain;
            profile.wins += 1;
        } else {
            uint256 penalty = (confidenceBps * confidenceBps * 260) / (BPS * BPS);
            newScore = penalty >= current ? 0 : current - penalty;
            profile.losses += 1;
        }

        profile.score = newScore;
        if (newScore < pruneThreshold) {
            profile.pruned = true;
            isPruned = true;
            emit AgentPruned(agent, newScore);
        }
        emit OutcomeRecorded(agent, profitable, confidenceBps, newScore, netDelta);
    }

    function getAgent(address agent) external view returns (AgentProfile memory) {
        return profiles[agent];
    }

    function getAllAgents() external view returns (address[] memory) {
        return agentList;
    }

    function maxCapitalFor(address agent, uint256 baseUnit) external view returns (uint256) {
        AgentProfile memory profile = profiles[agent];
        if (!profile.registered || profile.pruned || profile.score < pruneThreshold) {
            return 0;
        }
        if (profile.score < 600) {
            return 5 * baseUnit;
        }
        if (profile.score < 800) {
            return 12 * baseUnit;
        }
        return 25 * baseUnit;
    }
}
