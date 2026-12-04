// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IScheduleEngine} from "./interfaces/IScheduleEngine.sol";
import {IDexRouter} from "./interfaces/IDexRouter.sol";
import {IPriceOracle} from "./interfaces/IPriceOracle.sol";
import {IManagedToken} from "./interfaces/IManagedToken.sol";
import {IAgentRegistry} from "./interfaces/IAgentRegistry.sol";

contract ZoebiusVault {
    int64 public constant SCHEDULE_SUCCESS = 22;
    uint256 public constant BPS = 10_000;
    uint256 public constant SETTLE_GAS_LIMIT = 3_000_000;
    uint256 public constant FIRING_MARGIN_SEC = 3;
    uint256 public constant MAX_CAPACITY_PROBES = 8;
    uint256 public constant MIN_CONFIDENCE_BPS = 5_000;
    uint256 public constant MAX_CONFIDENCE_BPS = 9_900;

    struct Mandate {
        bytes32 mandateHash;
        uint256 minBondRatioBps;
        uint256 agentProfitShareBps;
        uint256 maxSlippageBps;
        uint256 maxOracleAgeSec;
        uint256 gasReserve;
    }

    struct Round {
        uint256 id;
        address agent;
        uint256 capitalAllocated;
        uint256 bondLocked;
        uint256 tokensBought;
        uint256 openedAt;
        uint256 deadline;
        uint256 scheduledSecond;
        address scheduleAddress;
        uint256 confidenceBps;
        bytes32 thesisHash;
        bool open;
        bool settled;
        uint256 capitalReturned;
        uint256 bondSlashed;
        uint256 agentReward;
    }

    address public immutable owner;
    IScheduleEngine public immutable scheduleEngine;
    IDexRouter public immutable dexRouter;
    IPriceOracle public immutable priceOracle;
    IManagedToken public immutable targetToken;
    IAgentRegistry public immutable agentRegistry;
    address public immutable wrappedNative;
    uint256 public immutable oneUnit;

    Mandate public mandate;
    uint256 public vaultPrincipal;
    uint256 public totalProtectedLosses;
    uint256 public totalNetProfit;
    uint256 public roundCount;
    uint256 public activeRoundId;

    mapping(uint256 => Round) private rounds;
    mapping(address => uint256) public pendingWithdrawals;

    event PrincipalDeposited(address indexed from, uint256 amount, uint256 totalPrincipal);
    event PrincipalWithdrawn(address indexed to, uint256 amount, uint256 totalPrincipal);
    event MandateUpdated(bytes32 indexed mandateHash, uint256 minBondRatioBps, uint256 agentProfitShareBps);
    event PositionUnderwritten(
        uint256 indexed roundId,
        address indexed agent,
        uint256 capitalAllocated,
        uint256 bondLocked,
        uint256 tokensBought,
        uint256 scheduledSecond,
        address scheduleAddress,
        bytes32 thesisHash
    );
    event PositionSettled(
        uint256 indexed roundId,
        address indexed agent,
        uint256 capitalAllocated,
        uint256 capitalReturned,
        uint256 bondSlashed,
        uint256 agentReward,
        uint256 newScore,
        bool agentPruned
    );
    event ReputationUpdateFailed(uint256 indexed roundId, address indexed agent);

    error Unauthorized();
    error RoundAlreadyOpen();
    error RoundNotOpen();
    error TooEarlyToSettle();
    error InvalidAmount();
    error InvalidConfidence();
    error CapitalExceedsAllowance();
    error InsufficientVaultPrincipal();
    error InsufficientFirstLossBond();
    error InsufficientGasReserve();
    error SlippageTooLoose();
    error StaleOrInvalidOracle();
    error ScheduleFailed(int64 code);
    error ScheduleCancelFailed(int64 code);
    error NoScheduleCapacity();
    error AssociationFailed(uint256 code);
    error TransferFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    constructor(
        address scheduleEngine_,
        address dexRouter_,
        address priceOracle_,
        address targetToken_,
        address wrappedNative_,
        address agentRegistry_,
        uint256 oneUnit_,
        Mandate memory initialMandate_
    ) {
        owner = msg.sender;
        scheduleEngine = IScheduleEngine(scheduleEngine_);
        dexRouter = IDexRouter(dexRouter_);
        priceOracle = IPriceOracle(priceOracle_);
        targetToken = IManagedToken(targetToken_);
        wrappedNative = wrappedNative_;
        agentRegistry = IAgentRegistry(agentRegistry_);
        oneUnit = oneUnit_;
        mandate = initialMandate_;
    }

    receive() external payable {}

    function associateTokens(address[] calldata tokens) external onlyOwner {
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 code = IManagedToken(tokens[i]).associate();
            if (code != 22 && code != 194) revert AssociationFailed(code);
        }
    }

    function updateMandate(Mandate calldata nextMandate) external onlyOwner {
        if (activeRoundId != 0) revert RoundAlreadyOpen();
        mandate = nextMandate;
        emit MandateUpdated(nextMandate.mandateHash, nextMandate.minBondRatioBps, nextMandate.agentProfitShareBps);
    }

    function depositPrincipal() external payable onlyOwner {
        if (msg.value == 0) revert InvalidAmount();
        vaultPrincipal += msg.value;
        emit PrincipalDeposited(msg.sender, msg.value, vaultPrincipal);
    }

    function withdrawPrincipal(uint256 amount) external onlyOwner {
        if (activeRoundId != 0) revert RoundAlreadyOpen();
        if (amount == 0 || amount > vaultPrincipal) revert InvalidAmount();
        vaultPrincipal -= amount;
        (bool ok,) = owner.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit PrincipalWithdrawn(owner, amount, vaultPrincipal);
    }

    function withdrawSpareGas(uint256 amount) external onlyOwner {
        if (activeRoundId != 0) revert RoundAlreadyOpen();
        uint256 spare = spareGasBalance();
        if (amount == 0 || amount > spare) revert InvalidAmount();
        (bool ok,) = owner.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function claimPending() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert InvalidAmount();
        pendingWithdrawals[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function spareGasBalance() public view returns (uint256) {
        uint256 locked = vaultPrincipal;
        if (activeRoundId != 0) {
            locked += rounds[activeRoundId].bondLocked;
        }
        if (address(this).balance <= locked) return 0;
        return address(this).balance - locked;
    }

    function quoteBuy(uint256 nativeAmount) public view returns (uint256) {
        address[] memory path = new address[](2);
        path[0] = wrappedNative;
        path[1] = address(targetToken);
        return dexRouter.getAmountsOut(nativeAmount, path)[1];
    }

    function quoteSell(uint256 tokenAmount) public view returns (uint256) {
        address[] memory path = new address[](2);
        path[0] = address(targetToken);
        path[1] = wrappedNative;
        return dexRouter.getAmountsOut(tokenAmount, path)[1];
    }

    function getRound(uint256 roundId) external view returns (Round memory) {
        return rounds[roundId];
    }

    function underwritePosition(
        uint256 capitalRequested,
        uint256 minTokensOut,
        uint256 horizonSec,
        uint256 confidenceBps,
        bytes32 thesisHash
    ) external payable returns (uint256 roundId) {
        if (activeRoundId != 0) revert RoundAlreadyOpen();
        if (capitalRequested == 0 || horizonSec < 15) revert InvalidAmount();
        if (confidenceBps < MIN_CONFIDENCE_BPS || confidenceBps > MAX_CONFIDENCE_BPS) revert InvalidConfidence();
        _verifyOracleFreshness();

        uint256 maxAllowed = agentRegistry.maxCapitalFor(msg.sender, oneUnit);
        if (capitalRequested > maxAllowed) revert CapitalExceedsAllowance();
        if (capitalRequested > vaultPrincipal) revert InsufficientVaultPrincipal();

        if (msg.value * BPS < capitalRequested * mandate.minBondRatioBps) {
            revert InsufficientFirstLossBond();
        }

        uint256 balanceBeforeEntry = address(this).balance - msg.value;
        if (balanceBeforeEntry < vaultPrincipal + mandate.gasReserve) {
            revert InsufficientGasReserve();
        }

        uint256 minAcceptable = (quoteBuy(capitalRequested) * (BPS - mandate.maxSlippageBps)) / BPS;
        if (minTokensOut < minAcceptable) revert SlippageTooLoose();

        vaultPrincipal -= capitalRequested;
        uint256 tokensBought = _buyTokens(capitalRequested, minTokensOut);

        roundCount += 1;
        roundId = roundCount;
        (uint256 deadline, uint256 scheduledSecond, address scheduleAddr) = _bookSettlement(roundId, horizonSec);

        rounds[roundId] = Round({
            id: roundId,
            agent: msg.sender,
            capitalAllocated: capitalRequested,
            bondLocked: msg.value,
            tokensBought: tokensBought,
            openedAt: block.timestamp,
            deadline: deadline,
            scheduledSecond: scheduledSecond,
            scheduleAddress: scheduleAddr,
            confidenceBps: confidenceBps,
            thesisHash: thesisHash,
            open: true,
            settled: false,
            capitalReturned: 0,
            bondSlashed: 0,
            agentReward: 0
        });
        activeRoundId = roundId;

        emit PositionUnderwritten(
            roundId,
            msg.sender,
            capitalRequested,
            msg.value,
            tokensBought,
            scheduledSecond,
            scheduleAddr,
            thesisHash
        );
    }

    function _buyTokens(uint256 capitalAmount, uint256 minTokensOut) private returns (uint256) {
        address[] memory buyPath = new address[](2);
        buyPath[0] = wrappedNative;
        buyPath[1] = address(targetToken);
        return dexRouter.swapExactETHForTokens{value: capitalAmount}(
            minTokensOut,
            buyPath,
            address(this),
            block.timestamp
        )[1];
    }

    function _bookSettlement(
        uint256 roundId,
        uint256 horizonSec
    ) private returns (uint256 deadline, uint256 scheduledSecond, address scheduleAddr) {
        deadline = block.timestamp + horizonSec;
        scheduledSecond = _findAvailableSecond(deadline + FIRING_MARGIN_SEC);
        int64 rc;
        (rc, scheduleAddr) = scheduleEngine.scheduleCall(
            address(this),
            scheduledSecond,
            SETTLE_GAS_LIMIT,
            0,
            abi.encodeCall(this.settlePosition, (roundId))
        );
        if (rc != SCHEDULE_SUCCESS || scheduleAddr == address(0)) revert ScheduleFailed(rc);
    }

    function settlePosition(uint256 roundId) external {
        Round storage round = rounds[roundId];
        if (!round.open) revert RoundNotOpen();
        if (block.timestamp < round.deadline) revert TooEarlyToSettle();
        _executeSettlement(round);
    }

    function closePositionEarly(uint256 roundId) external {
        Round storage round = rounds[roundId];
        if (!round.open) revert RoundNotOpen();
        if (msg.sender != round.agent && msg.sender != owner) revert Unauthorized();

        int64 rc = scheduleEngine.deleteSchedule(round.scheduleAddress);
        if (rc != SCHEDULE_SUCCESS) revert ScheduleCancelFailed(rc);

        _executeSettlement(round);
    }

    function _executeSettlement(Round storage round) private {
        round.open = false;
        round.settled = true;
        activeRoundId = 0;

        if (!targetToken.approve(address(dexRouter), round.tokensBought)) revert TransferFailed();

        address[] memory sellPath = new address[](2);
        sellPath[0] = address(targetToken);
        sellPath[1] = wrappedNative;
        uint256 exitFloor = (quoteSell(round.tokensBought) * (BPS - mandate.maxSlippageBps)) / BPS;

        uint256 returned = dexRouter.swapExactTokensForETH(
            round.tokensBought,
            exitFloor,
            sellPath,
            address(this),
            block.timestamp
        )[1];

        round.capitalReturned = returned;

        uint256 agentPayout;
        bool profitable = returned > round.capitalAllocated;

        if (returned >= round.capitalAllocated) {
            uint256 profit = returned - round.capitalAllocated;
            uint256 fee = (profit * mandate.agentProfitShareBps) / BPS;
            uint256 vaultGain = profit - fee;
            vaultPrincipal += round.capitalAllocated + vaultGain;
            totalNetProfit += vaultGain;
            round.agentReward = fee;
            agentPayout = round.bondLocked + fee;
        } else {
            uint256 loss = round.capitalAllocated - returned;
            uint256 slashed = loss > round.bondLocked ? round.bondLocked : loss;
            vaultPrincipal += returned + slashed;
            totalProtectedLosses += slashed;
            round.bondSlashed = slashed;
            agentPayout = round.bondLocked - slashed;
        }

        (uint256 newScore, bool pruned) = _recordReputation(round, profitable, returned);

        if (agentPayout > 0) {
            (bool ok,) = round.agent.call{value: agentPayout}("");
            if (!ok) {
                pendingWithdrawals[round.agent] += agentPayout;
            }
        }

        emit PositionSettled(
            round.id,
            round.agent,
            round.capitalAllocated,
            returned,
            round.bondSlashed,
            round.agentReward,
            newScore,
            pruned
        );
    }

    function _recordReputation(
        Round storage round,
        bool profitable,
        uint256 returned
    ) private returns (uint256 newScore, bool pruned) {
        int256 netDelta = int256(returned) - int256(round.capitalAllocated);
        try agentRegistry.recordOutcome(round.agent, profitable, round.confidenceBps, netDelta) returns (
            uint256 score,
            bool isPruned
        ) {
            return (score, isPruned);
        } catch {
            emit ReputationUpdateFailed(round.id, round.agent);
            return (agentRegistry.getAgent(round.agent).score, false);
        }
    }

    function _verifyOracleFreshness() private view {
        (uint80 roundId, int256 answer,, uint256 updatedAt, uint80 answeredInRound) = priceOracle.latestRoundData();
        if (answer <= 0 || updatedAt == 0 || answeredInRound < roundId) {
            revert StaleOrInvalidOracle();
        }
        if (block.timestamp > updatedAt && block.timestamp - updatedAt > mandate.maxOracleAgeSec) {
            revert StaleOrInvalidOracle();
        }
    }

    function _findAvailableSecond(uint256 baseSecond) private view returns (uint256) {
        uint256 offset = 0;
        for (uint256 i = 0; i < MAX_CAPACITY_PROBES; i++) {
            uint256 candidate = baseSecond + offset;
            if (scheduleEngine.hasScheduleCapacity(candidate, SETTLE_GAS_LIMIT)) {
                return candidate;
            }
            offset = offset == 0 ? 1 : offset * 2;
        }
        revert NoScheduleCapacity();
    }
}
