const ROUNDS_ABI = [
  "function status() view returns ((uint256 roundId, uint8 phase, uint64 commitEnd, uint64 revealEnd, uint64 settleAfter, uint256 entrants, uint256 principal, uint256 tokens, uint256 nav, uint256 totalShares, uint256 heldBonds, bool running, uint256 agentCount))",
  "function agents(address) view returns (bool joined, uint256 reputation)",
  "function entryOf(uint256, address) view returns ((bytes32 commitHash, uint256 bond, uint256 probBps, bool revealed))",
  "function pending(address) view returns (uint256)",
  "function commitmentOf(uint256 roundId, address agent, uint256 probBps, bytes32 salt) view returns (bytes32)",
  "function join()",
  "function commit(bytes32) payable",
  "function reveal(uint256, bytes32)",
  "function claim()",
];

module.exports = { ROUNDS_ABI };
