import {
  clockAt,
  nowIn,
  overview,
  type Phase,
  pastRounds,
  phaseStart,
  round,
  target,
  trade,
} from "@/components/rounds/mock";
import { pastRound, payoutsOf } from "@/components/rounds/past";
import { after, current, noise, priceIn } from "@/components/rounds/round";


export const minAmount = 1;
export const opensAgainAt = clockAt(phaseStart.Settle);
export const decideAt = clockAt(phaseStart.Decide);

const before = { hbar: 14_509.4, usdc: 3_035.12 };
const valueAtEntry = before.hbar + before.usdc / round.entryPrice;
const totalShares = 24_310;
const liveBonds = current.forecasters.reduce((sum, f) => sum + f.bond, 0);

export const startingVisitor = { shares: 402.18, deposited: 400, wallet: 1_240.5, walletUsdc: 0 };
export type Visitor = typeof startingVisitor;

export type Moves = { hbar: number; usdc: number; shares: number };
export const noMoves: Moves = { hbar: 0, usdc: 0, shares: 0 };

export function vaultAt(phase: Phase, moves: Moves = noMoves) {
  const traded = after(phase, "Wait");
  const hbar = before.hbar + (traded ? trade.hbar : 0) + moves.hbar;
  const usdc = before.usdc - (traded ? trade.hbar * round.entryPrice : 0) + moves.usdc;
  const price = phase === "Settle" ? round.exitPrice : priceIn(current, nowIn[phase]);
  const usd = hbar * price + usdc;
  const value = usd / price;
  const shares = totalShares + moves.shares;
  return {
    hbar,
    usdc,
    price,
    usd,
    value,
    mix: (hbar * price) / usd,
    target: after(phase, "Decide") ? target : null,
    traded,
    shares,
    sharePrice: value / shares,
  };
}
export type Vault = ReturnType<typeof vaultAt>;

export type RoundResult = {
  n: number;
  pct: number;
  hbar: number;
  toAgents: number;
  fromBonds: number;
  settled: boolean;
};

export function liveResult(phase: Phase): RoundResult | null {
  if (phase !== "Wait" && phase !== "Settle") return null;
  const price = phase === "Settle" ? round.exitPrice : priceIn(current, nowIn[phase]);
  const pct = (target - 0.5) * (price / round.entryPrice - 1);
  const hbar = pct * valueAtEntry;
  return {
    n: round.n,
    pct,
    hbar,
    toAgents: hbar > 0 ? 0.2 * hbar : 0,
    fromBonds: hbar < 0 ? Math.min(-hbar, 0.2 * liveBonds) : 0,
    settled: phase === "Settle",
  };
}

export const pastResults: RoundResult[] = pastRounds.map((_, i) => {
  const r = pastRounds.at(-1 - i)!;
  const p = payoutsOf(pastRound(r.n)!);
  return {
    n: r.n,
    pct: r.vault,
    hbar: p.result,
    toAgents: p.profitShare,
    fromBonds: p.firstLoss,
    settled: true,
  };
});

export const history = (() => {
  const days = 36;
  const end = overview.vaultVsHolding;
  return Array.from({ length: days }, (_, i) => {
    const t = i / (days - 1);
    const wobble =
      Math.sin(t * Math.PI) *
      (0.006 * Math.sin(i / 2.3) + 0.004 * (noise(`vault-day-${i}`) - 0.5) - 0.004);
    const date = new Date(Date.UTC(2026, 10, 1 + i));
    return {
      label: date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      pct: end * t ** 1.15 + wobble,
    };
  });
})();
export const since = overview.since;
