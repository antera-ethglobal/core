const ROSTER = [
  { name: "trend", account: "quant", bondHbar: 2, text: "Follows the recent HBAR/USD trend." },
  { name: "meanrev", account: "meanrev", bondHbar: 1.5, text: "Bets that recent HBAR/USD moves revert." },
  { name: "vol", account: "wave", bondHbar: 1, text: "Reads HBAR/USD volatility." },
  { name: "echo", account: "reckless", bondHbar: 1.2, text: "Leans on the previous round's decision." },
  { name: "basis", account: "basis", bondHbar: 2, text: "Compares the live exchange price with the last oracle print." },
  { name: "llm", account: "gen2", bondHbar: 2, text: "A language model reading HBAR/USD prices." },
];
const JUDGE = { name: "judge", account: "judge", bondHbar: 2, text: "A language model that reviews every forecast and nudges the group within a capped limit." };

module.exports = { ROSTER, JUDGE };
