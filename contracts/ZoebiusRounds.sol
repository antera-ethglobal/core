// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IScheduleEngine} from "./interfaces/IScheduleEngine.sol";
import {IDexRouter} from "./interfaces/IDexRouter.sol";
import {IPriceOracle} from "./interfaces/IPriceOracle.sol";
import {IManagedToken} from "./interfaces/IManagedToken.sol";

contract ZoebiusRounds {
    int64 public constant SCHEDULE_SUCCESS = 22;
    uint256 public constant BPS = 10_000;
    uint256 public constant ONE = 100_000_000;
    uint256 public constant MIN_PROB_BPS = 1_000;
    uint256 public constant MAX_PROB_BPS = 9_000;
    uint256 public constant MAX_FIRST_LOSS_BPS = 2_000;
    uint256 public constant MAX_AGENTS = 8;
    uint256 public constant START_REPUTATION = 5_000;
    uint256 public constant FLOOR_REPUTATION = 1_000;
    uint256 public constant CEIL_REPUTATION = 30_000;
    uint256 public constant MAX_CAPACITY_PROBES = 8;
    uint256 public constant SCHEDULE_LAG_SEC = 5;

    enum Phase {
        None,
        Open,
        Decided,
        Settled,
        Voided
    }

    struct Config {
        uint256 commitSec;
        uint256 revealSec;
        uint256 horizonSec;
        uint256 retrySec;
        uint256 maxWaitSec;
        uint256 minBond;
        uint256 thresholdBps;
        uint256 sizeCapBps;
        uint256 maxPosition;
        uint256 firstLossBps;
        uint256 carryBps;
        uint256 maxSlippageBps;
        uint256 learningBps;
        uint256 pruneBelow;
        uint256 gasFloor;
        uint256 decideGas;
        uint256 settleGas;
        uint256 minTrade;
    }

    struct Round {
        Phase phase;
        uint64 commitEnd;
        uint64 revealEnd;
        uint64 settleAfter;
        uint256 consensusBps;
        uint256 revealedBond;
        uint256 targetHbarBps;
        int256 traded;
        uint256 hbarBefore;
        uint256 tokensBefore;
        int256 entryPrice;
        uint256 entryUpdatedAt;
        int256 exitPrice;
        int256 pnl;
        bool up;
        address[] agents;
    }

    struct Status {
        uint256 roundId;
        Phase phase;
        uint64 commitEnd;
        uint64 revealEnd;
        uint64 settleAfter;
        uint256 entrants;
        uint256 principal;
        uint256 tokens;
        uint256 nav;
        uint256 totalShares;
        uint256 heldBonds;
        bool running;
        uint256 agentCount;
    }

    struct Entry {
        bytes32 commitHash;
        uint256 bond;
        uint256 probBps;
        bool revealed;
    }

    struct Agent {
        bool joined;
        uint256 reputation;
    }

    struct Blend {
        address agent;
        uint256 crowdBps;
        uint256 aggregatorBps;
        uint256 finalBps;
    }

    address public immutable owner;
    IScheduleEngine public immutable scheduleEngine;
    IDexRouter public immutable dexRouter;
    IPriceOracle public immutable priceOracle;
    IManagedToken public immutable hedgeToken;
    address public immutable wrappedNative;
    uint256 public immutable blendSec;
    uint256 public immutable maxShiftBps;

    Config public config;
    bool public running;
    uint256 public principal;
    uint256 public totalShares;
    uint256 public heldBonds;
    uint256 public pendingTotal;
    uint256 public roundCount;
    address public aggregator;

    address[] private agentList;
    mapping(address => Agent) public agents;
    mapping(uint256 => Round) private rounds;
    mapping(uint256 => mapping(address => Entry)) private entries;
    mapping(address => uint256) public pending;
    mapping(address => uint256) public shares;
    mapping(uint256 => Blend) private blends;

    event Deposited(address indexed depositor, uint256 amount, uint256 sharesMinted);
    event Withdrawn(address indexed depositor, uint256 amount, uint256 sharesBurned);
    event Joined(address indexed agent, uint256 reputation);
    event RoundOpened(uint256 indexed roundId, uint256 commitEnd, uint256 revealEnd);
    event Committed(uint256 indexed roundId, address indexed agent, bytes32 commitHash, uint256 bond);
    event Revealed(uint256 indexed roundId, address indexed agent, uint256 probBps);
    event Forfeited(uint256 indexed roundId, address indexed agent, uint256 bond);
    event Decided(uint256 indexed roundId, uint256 consensusBps, uint256 targetHbarBps, int256 traded, int256 entryPrice, uint256 settleAfter);
    event SettleDeferred(uint256 indexed roundId, uint256 nextTry);
    event Settled(uint256 indexed roundId, bool up, int256 exitPrice, int256 pnl, uint256 coverFromBonds, uint256 carryToAgents);
    event Scored(uint256 indexed roundId, address indexed agent, uint256 probBps, uint256 brier, uint256 payout, uint256 reputation);
    event Voided(uint256 indexed roundId);
    event ScheduleMissed(uint256 indexed roundId, bytes4 step, int64 code);
    event Halted(uint256 indexed roundId, bool lowGas);
    event Claimed(address indexed agent, uint256 amount);
    event AggregatorSet(address indexed aggregator);
    event Blended(uint256 indexed roundId, address indexed aggregator, uint256 probBps, uint256 bond);
    event Combined(uint256 indexed roundId, uint256 crowdBps, uint256 aggregatorBps, uint256 finalBps);

    error Unauthorized();
    error InvalidConfig();
    error InvalidAmount();
    error WrongPhase();
    error AlreadyCommitted();
    error NotJoined();
    error Pruned();
    error RoundFull();
    error BadReveal();
    error TransferFailed();
    error AssociationFailed(uint256 code);

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    constructor(
        address scheduleEngine_,
        address dexRouter_,
        address priceOracle_,
        address hedgeToken_,
        address wrappedNative_,
        Config memory config_,
        uint256 blendSec_,
        uint256 maxShiftBps_
    ) {
        if (config_.firstLossBps > MAX_FIRST_LOSS_BPS || config_.thresholdBps <= BPS / 2 || config_.thresholdBps >= BPS) {
            revert InvalidConfig();
        }
        if (config_.sizeCapBps > BPS || config_.carryBps > BPS || config_.maxSlippageBps > BPS || config_.minBond == 0 || config_.decideGas == 0 || config_.settleGas == 0 || config_.minTrade == 0) {
            revert InvalidConfig();
        }
        if (maxShiftBps_ > BPS / 2) revert InvalidConfig();
        owner = msg.sender;
        scheduleEngine = IScheduleEngine(scheduleEngine_);
        dexRouter = IDexRouter(dexRouter_);
        priceOracle = IPriceOracle(priceOracle_);
        hedgeToken = IManagedToken(hedgeToken_);
        wrappedNative = wrappedNative_;
        config = config_;
        blendSec = blendSec_;
        maxShiftBps = maxShiftBps_;
    }

    receive() external payable {}

    function associate() external onlyOwner {
        uint256 code = hedgeToken.associate();
        if (code != 22 && code != 194) revert AssociationFailed(code);
    }

    function deposit() external payable {
        if (msg.value == 0) revert InvalidAmount();
        if (rounds[roundCount].phase == Phase.Decided) revert WrongPhase();
        uint256 value = nav();
        uint256 minted = totalShares == 0 || value == 0 ? msg.value : (msg.value * totalShares) / value;
        if (minted == 0) revert InvalidAmount();
        shares[msg.sender] += minted;
        totalShares += minted;
        principal += msg.value;
        emit Deposited(msg.sender, msg.value, minted);
    }

    function withdraw(uint256 shareAmount) external {
        if (rounds[roundCount].phase == Phase.Decided) revert WrongPhase();
        if (shareAmount == 0 || shareAmount > shares[msg.sender]) revert InvalidAmount();
        uint256 hbarPart = (principal * shareAmount) / totalShares;
        uint256 tokenPart = (tokenBalance() * shareAmount) / totalShares;
        shares[msg.sender] -= shareAmount;
        totalShares -= shareAmount;
        principal -= hbarPart;
        uint256 amount = hbarPart + (tokenPart > 0 ? _sellTokens(tokenPart) : 0);
        _send(msg.sender, amount);
        emit Withdrawn(msg.sender, amount, shareAmount);
    }

    function withdrawSpare(uint256 amount) external onlyOwner {
        if (amount == 0 || amount > spareBalance()) revert InvalidAmount();
        _send(owner, amount);
    }

    function setGas(uint256 decideGas, uint256 settleGas) external onlyOwner {
        if (decideGas == 0 || settleGas == 0) revert InvalidConfig();
        config.decideGas = decideGas;
        config.settleGas = settleGas;
    }

    function setAggregator(address aggregator_) external onlyOwner {
        aggregator = aggregator_;
        emit AggregatorSet(aggregator_);
    }

    function start() external {
        Phase phase = rounds[roundCount].phase;
        if (running || phase == Phase.Open || phase == Phase.Decided) revert WrongPhase();
        running = true;
        _openRound();
    }

    function halt() external onlyOwner {
        running = false;
        emit Halted(roundCount, false);
    }

    function join() external {
        if (agents[msg.sender].joined) revert AlreadyCommitted();
        agents[msg.sender] = Agent({joined: true, reputation: START_REPUTATION});
        agentList.push(msg.sender);
        emit Joined(msg.sender, START_REPUTATION);
    }

    function commit(bytes32 commitHash) external payable {
        Round storage round = rounds[roundCount];
        if (round.phase != Phase.Open || block.timestamp >= round.commitEnd) revert WrongPhase();
        Agent storage agent = agents[msg.sender];
        if (!agent.joined) revert NotJoined();
        if (agent.reputation < config.pruneBelow) revert Pruned();
        if (msg.value < config.minBond) revert InvalidAmount();
        if (entries[roundCount][msg.sender].bond != 0) revert AlreadyCommitted();
        if (round.agents.length >= MAX_AGENTS) revert RoundFull();
        entries[roundCount][msg.sender] = Entry({commitHash: commitHash, bond: msg.value, probBps: 0, revealed: false});
        round.agents.push(msg.sender);
        heldBonds += msg.value;
        emit Committed(roundCount, msg.sender, commitHash, msg.value);
    }

    function reveal(uint256 probBps, bytes32 salt) external {
        Round storage round = rounds[roundCount];
        if (round.phase != Phase.Open || block.timestamp < round.commitEnd || block.timestamp >= round.revealEnd) {
            revert WrongPhase();
        }
        Entry storage entry = entries[roundCount][msg.sender];
        if (entry.bond == 0 || entry.revealed) revert BadReveal();
        if (probBps < MIN_PROB_BPS || probBps > MAX_PROB_BPS) revert BadReveal();
        if (commitmentOf(roundCount, msg.sender, probBps, salt) != entry.commitHash) revert BadReveal();
        entry.probBps = probBps;
        entry.revealed = true;
        emit Revealed(roundCount, msg.sender, probBps);
    }

    function blend(uint256 probBps) external payable {
        uint256 roundId = roundCount;
        Round storage round = rounds[roundId];
        if (round.phase != Phase.Open || block.timestamp < round.revealEnd || block.timestamp >= decideAt(roundId)) {
            revert WrongPhase();
        }
        if (msg.sender != aggregator) revert Unauthorized();
        if (!agents[msg.sender].joined) revert NotJoined();
        if (agents[msg.sender].reputation < config.pruneBelow) revert Pruned();
        if (msg.value < config.minBond) revert InvalidAmount();
        if (entries[roundId][msg.sender].bond != 0) revert AlreadyCommitted();
        if (round.agents.length >= MAX_AGENTS) revert RoundFull();
        if (probBps < MIN_PROB_BPS || probBps > MAX_PROB_BPS) revert BadReveal();
        entries[roundId][msg.sender] = Entry({commitHash: bytes32(0), bond: msg.value, probBps: probBps, revealed: true});
        round.agents.push(msg.sender);
        heldBonds += msg.value;
        blends[roundId].agent = msg.sender;
        blends[roundId].aggregatorBps = probBps;
        emit Blended(roundId, msg.sender, probBps, msg.value);
    }

    function decide() external {
        uint256 roundId = roundCount;
        Round storage round = rounds[roundId];
        if (round.phase != Phase.Open || block.timestamp < decideAt(roundId)) revert WrongPhase();
        _forfeitSilent(roundId, round);
        (, int256 price,, uint256 updatedAt,) = priceOracle.latestRoundData();
        if (round.revealedBond == 0 || price <= 0) {
            if (round.agents.length == 0) {
                running = false;
                emit Halted(roundId, false);
            }
            _void(roundId, round);
            return;
        }
        round.consensusBps = _combine(roundId, round);
        round.entryPrice = price;
        round.entryUpdatedAt = updatedAt;
        _rebalance(round);
        round.settleAfter = uint64(block.timestamp + config.horizonSec);
        round.phase = Phase.Decided;
        emit Decided(roundId, round.consensusBps, round.targetHbarBps, round.traded, price, round.settleAfter);
        _schedule(roundId, this.settle.selector, round.settleAfter, config.settleGas);
    }

    function settle() external {
        uint256 roundId = roundCount;
        Round storage round = rounds[roundId];
        if (round.phase != Phase.Decided || block.timestamp < round.settleAfter) revert WrongPhase();
        (, int256 price,, uint256 updatedAt,) = priceOracle.latestRoundData();
        if (updatedAt <= round.entryUpdatedAt || price <= 0) {
            if (block.timestamp < round.settleAfter + config.maxWaitSec) {
                uint256 nextTry = block.timestamp + config.retrySec;
                emit SettleDeferred(roundId, nextTry);
                _schedule(roundId, this.settle.selector, nextTry, config.settleGas);
                return;
            }
            _void(roundId, round);
            return;
        }
        _finalize(roundId, round, price);
    }

    function claim() external {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert InvalidAmount();
        pending[msg.sender] = 0;
        pendingTotal -= amount;
        _send(msg.sender, amount);
        emit Claimed(msg.sender, amount);
    }

    function decideAt(uint256 roundId) public view returns (uint256) {
        return rounds[roundId].revealEnd + blendSec;
    }

    function blendOf(uint256 roundId) external view returns (Blend memory) {
        return blends[roundId];
    }

    function commitmentOf(uint256 roundId, address agent, uint256 probBps, bytes32 salt) public pure returns (bytes32) {
        return keccak256(abi.encode(roundId, agent, probBps, salt));
    }

    function worth(uint256 shareAmount) public view returns (uint256) {
        return totalShares == 0 ? 0 : (shareAmount * nav()) / totalShares;
    }

    function tokenBalance() public view returns (uint256) {
        return hedgeToken.balanceOf(address(this));
    }

    function nav() public view returns (uint256) {
        return principal + _hbarValue(tokenBalance());
    }

    function spareBalance() public view returns (uint256) {
        uint256 locked = principal + heldBonds + pendingTotal;
        return address(this).balance > locked ? address(this).balance - locked : 0;
    }

    function status() external view returns (Status memory) {
        Round storage round = rounds[roundCount];
        return Status({
            roundId: roundCount,
            phase: round.phase,
            commitEnd: round.commitEnd,
            revealEnd: round.revealEnd,
            settleAfter: round.settleAfter,
            entrants: round.agents.length,
            principal: principal,
            tokens: tokenBalance(),
            nav: nav(),
            totalShares: totalShares,
            heldBonds: heldBonds,
            running: running,
            agentCount: agentList.length
        });
    }

    function getRound(uint256 roundId) external view returns (Round memory) {
        return rounds[roundId];
    }

    function entryOf(uint256 roundId, address agent) external view returns (Entry memory) {
        return entries[roundId][agent];
    }

    function agentAddresses() external view returns (address[] memory) {
        return agentList;
    }

    function _openRound() private {
        if (spareBalance() < config.gasFloor) {
            running = false;
            emit Halted(roundCount, true);
            return;
        }
        roundCount += 1;
        Round storage round = rounds[roundCount];
        round.phase = Phase.Open;
        round.commitEnd = uint64(block.timestamp + config.commitSec);
        round.revealEnd = uint64(round.commitEnd + config.revealSec);
        emit RoundOpened(roundCount, round.commitEnd, round.revealEnd);
        _schedule(roundCount, this.decide.selector, decideAt(roundCount), config.decideGas);
    }

    function _forfeitSilent(uint256 roundId, Round storage round) private {
        for (uint256 i = 0; i < round.agents.length; i++) {
            Entry storage entry = entries[roundId][round.agents[i]];
            if (entry.revealed) {
                round.revealedBond += entry.bond;
            } else {
                heldBonds -= entry.bond;
                principal += entry.bond;
                emit Forfeited(roundId, round.agents[i], entry.bond);
            }
        }
    }

    function _combine(uint256 roundId, Round storage round) private returns (uint256) {
        Blend storage mix = blends[roundId];
        uint256 crowd = _consensus(roundId, round, mix.agent);
        uint256 finalBps = mix.agent == address(0) ? crowd : _shift(crowd, mix.aggregatorBps, agents[mix.agent].reputation);
        mix.crowdBps = crowd;
        mix.finalBps = finalBps;
        emit Combined(roundId, crowd, mix.aggregatorBps, finalBps);
        return finalBps;
    }

    function _shift(uint256 crowd, uint256 opinion, uint256 reputation) private view returns (uint256) {
        uint256 gap = opinion > crowd ? opinion - crowd : crowd - opinion;
        if (gap > maxShiftBps) gap = maxShiftBps;
        uint256 moved = (gap * reputation) / (reputation + START_REPUTATION);
        return opinion > crowd ? crowd + moved : crowd - moved;
    }

    function _consensus(uint256 roundId, Round storage round, address skip) private view returns (uint256) {
        uint256 weightSum;
        uint256 weighted;
        for (uint256 i = 0; i < round.agents.length; i++) {
            if (round.agents[i] == skip) continue;
            Entry storage entry = entries[roundId][round.agents[i]];
            if (!entry.revealed) continue;
            uint256 weight = entry.bond * agents[round.agents[i]].reputation;
            weightSum += weight;
            weighted += weight * entry.probBps;
        }
        return weightSum == 0 ? BPS / 2 : weighted / weightSum;
    }

    function _targetHbarBps(uint256 consensusBps) private view returns (uint256) {
        bool bullish = consensusBps >= config.thresholdBps;
        bool bearish = consensusBps + config.thresholdBps <= BPS;
        if (!bullish && !bearish) return BPS / 2;
        uint256 conviction = bullish ? (consensusBps - BPS / 2) * 2 : (BPS / 2 - consensusBps) * 2;
        if (conviction > config.sizeCapBps) conviction = config.sizeCapBps;
        return bullish ? BPS / 2 + conviction / 2 : BPS / 2 - conviction / 2;
    }

    function _rebalance(Round storage round) private {
        round.hbarBefore = principal;
        round.tokensBefore = tokenBalance();
        uint256 value = nav();
        if (value == 0) return;
        round.targetHbarBps = _targetHbarBps(round.consensusBps);
        uint256 want = (value * round.targetHbarBps) / BPS;
        bool bearish = round.consensusBps + config.thresholdBps <= BPS;
        bool bullish = round.consensusBps >= config.thresholdBps;
        if (want > principal && !bearish) {
            uint256 diff = _min(want - principal, config.maxPosition);
            if (diff < config.minTrade) return;
            uint256 received = _sellTokens((tokenBalance() * diff) / (value - principal));
            principal += received;
            round.traded = int256(received);
        } else if (want < principal && !bullish) {
            uint256 diff = _min(principal - want, config.maxPosition);
            if (diff < config.minTrade) return;
            principal -= diff;
            _buyTokens(diff);
            round.traded = -int256(diff);
        }
    }

    function _finalize(uint256 roundId, Round storage round, int256 price) private {
        round.exitPrice = price;
        round.up = price > round.entryPrice;
        round.pnl = int256(nav()) - int256(round.hbarBefore + _hbarValue(round.tokensBefore));
        uint256 cover;
        uint256 carry;
        if (round.pnl < 0) {
            cover = _min(uint256(-round.pnl), (round.revealedBond * config.firstLossBps) / BPS);
        } else {
            carry = (uint256(round.pnl) * config.carryBps) / BPS;
        }
        uint256 paid = _payAgents(roundId, round, cover, carry);
        heldBonds -= round.revealedBond;
        principal = principal + round.revealedBond - paid;
        round.phase = Phase.Settled;
        emit Settled(roundId, round.up, price, round.pnl, cover, carry);
        _next();
    }

    function _payAgents(uint256 roundId, Round storage round, uint256 cover, uint256 carry) private returns (uint256 paid) {
        uint256 bondSum = round.revealedBond;
        uint256 avgScore = _averageBrier(roundId, round);
        for (uint256 i = 0; i < round.agents.length; i++) {
            address agentAddr = round.agents[i];
            Entry storage entry = entries[roundId][agentAddr];
            if (!entry.revealed) continue;
            uint256 brier = _brier(entry.probBps, round.up);
            uint256 lambert = (entry.bond * (ONE + brier - avgScore)) / ONE;
            uint256 gross = lambert + (entry.bond * carry) / bondSum;
            uint256 coverShare = (entry.bond * cover) / bondSum;
            uint256 payout = gross > coverShare ? gross - coverShare : 0;
            _credit(agentAddr, payout);
            paid += payout;
            uint256 reputation = _nextReputation(agents[agentAddr].reputation, brier, avgScore);
            agents[agentAddr].reputation = reputation;
            emit Scored(roundId, agentAddr, entry.probBps, brier, payout, reputation);
        }
    }

    function _averageBrier(uint256 roundId, Round storage round) private view returns (uint256) {
        uint256 weighted;
        for (uint256 i = 0; i < round.agents.length; i++) {
            Entry storage entry = entries[roundId][round.agents[i]];
            if (entry.revealed) weighted += entry.bond * _brier(entry.probBps, round.up);
        }
        return (weighted + round.revealedBond - 1) / round.revealedBond;
    }

    function _brier(uint256 probBps, bool up) private pure returns (uint256) {
        uint256 miss = up ? BPS - probBps : probBps;
        return ONE - miss * miss;
    }

    function _nextReputation(uint256 reputation, uint256 brier, uint256 avgScore) private view returns (uint256) {
        uint256 grown = brier >= avgScore
            ? reputation + (reputation * config.learningBps * (brier - avgScore)) / BPS / ONE
            : reputation - (reputation * config.learningBps * (avgScore - brier)) / BPS / ONE;
        if (grown < FLOOR_REPUTATION) return FLOOR_REPUTATION;
        if (grown > CEIL_REPUTATION) return CEIL_REPUTATION;
        return grown;
    }

    function _void(uint256 roundId, Round storage round) private {
        for (uint256 i = 0; i < round.agents.length; i++) {
            Entry storage entry = entries[roundId][round.agents[i]];
            if (entry.revealed) _credit(round.agents[i], entry.bond);
        }
        heldBonds -= round.revealedBond;
        round.phase = Phase.Voided;
        emit Voided(roundId);
        _next();
    }

    function _next() private {
        if (running) _openRound();
    }

    function _credit(address agent, uint256 amount) private {
        if (amount == 0) return;
        pending[agent] += amount;
        pendingTotal += amount;
    }

    function _hbarValue(uint256 tokens) private view returns (uint256) {
        if (tokens == 0) return 0;
        return dexRouter.getAmountsOut(tokens, _path(address(hedgeToken), wrappedNative))[1];
    }

    function _buyTokens(uint256 amount) private returns (uint256) {
        address[] memory path = _path(wrappedNative, address(hedgeToken));
        uint256 floor = (dexRouter.getAmountsOut(amount, path)[1] * (BPS - config.maxSlippageBps)) / BPS;
        return dexRouter.swapExactETHForTokens{value: amount}(floor, path, address(this), block.timestamp)[1];
    }

    function _sellTokens(uint256 tokens) private returns (uint256) {
        address[] memory path = _path(address(hedgeToken), wrappedNative);
        if (!hedgeToken.approve(address(dexRouter), tokens)) revert TransferFailed();
        uint256 floor = (dexRouter.getAmountsOut(tokens, path)[1] * (BPS - config.maxSlippageBps)) / BPS;
        return dexRouter.swapExactTokensForETH(tokens, floor, path, address(this), block.timestamp)[1];
    }

    function _schedule(uint256 roundId, bytes4 step, uint256 second, uint256 gasLimit) private {
        uint256 slot = _findAvailableSecond(second + SCHEDULE_LAG_SEC, gasLimit);
        (int64 code, address scheduled) = scheduleEngine.scheduleCall(
            address(this),
            slot,
            gasLimit,
            0,
            abi.encodeWithSelector(step)
        );
        if (code != SCHEDULE_SUCCESS || scheduled == address(0)) emit ScheduleMissed(roundId, step, code);
    }

    function _findAvailableSecond(uint256 base, uint256 gasLimit) private view returns (uint256) {
        uint256 offset;
        for (uint256 i = 0; i < MAX_CAPACITY_PROBES; i++) {
            if (scheduleEngine.hasScheduleCapacity(base + offset, gasLimit)) return base + offset;
            offset = offset == 0 ? 1 : offset * 2;
        }
        return base;
    }

    function _path(address from, address to) private pure returns (address[] memory path) {
        path = new address[](2);
        path[0] = from;
        path[1] = to;
    }

    function _send(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function _min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }
}
