import {
  crowdOf,
  type Forecaster,
  forecasters,
  judge,
  type PastRound,
  pastRounds,
  priceFrom,
  roundLength,
} from "./mock";
import {
  agentKey,
  decisionOf,
  noise,
  type PricePoint,
  revealTime,
  type RoundData,
  sealedAt,
  settledIn,
} from "./round";


export type HcsRecord = {
  seq: number;
  at: number;
  kind: "Seal" | "Reveal" | "Judge" | "Decide" | "Settle";
  name?: string;
  href: string;
};

export type PastRoundData = {
  line: PastRound;
  data: RoundData;
  settledAt: string;
  backed: Record<string, number>;
  vaultValue: number;
  records: HcsRecord[];
};

export const topic = judge.hcs;
export const topicId = topic.split("/").at(-1)!;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function forecastsFor(n: number, crowd: number): Forecaster[] {
  const list = forecasters.map((f, i) => {
    const key = `${f.name}#${n}`;
    const missed = i > 0 && noise(key + "m") < (f.p === null ? 0.15 : 0.04);
    return {
      ...f,
      bond: Math.round((f.bond * (0.85 + 0.3 * noise(key + "b"))) / 50) * 50,
      p: missed ? null : (noise(key + "p") - 0.5) * 0.5,
      early: noise(key + "e") < 0.55,
    };
  });
  const at = (shift: number) =>
    list.map((f) => (f.p === null ? f : { ...f, p: clamp(crowd + f.p + shift, 0.05, 0.95) }));
  let lo = -1;
  let hi = 1;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (crowdOf(at(mid).filter((f) => f.p !== null))! < crowd) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2);
}

function pricesFor(n: number, entry: number, exit: number): PricePoint[] {
  const raw = (t: number) =>
    0.2838 +
    0.0011 * Math.sin(t / 3.1 + n) +
    0.0005 * Math.sin(t / 1.3 + 1 + 2 * n) +
    0.00018 * Math.sin(t * 4.7 + n);
  const a = entry - raw(9);
  const b = (exit - raw(24) - a) / 15;
  const points: PricePoint[] = [];
  for (let t = priceFrom; t <= roundLength + 1e-9; t += 0.25) {
    points.push({ t, price: raw(t) + a + b * Math.max(0, t - 9) });
  }
  return points;
}

const pctText = (x: number) => `${Math.round(x * 100)}%`;

function reasoningFor(list: Forecaster[], crowd: number, correction: number) {
  const revealed = list.filter((f) => f.p !== null);
  const up = crowd >= 0.5;
  const side = revealed
    .filter((f) => f.p! >= 0.5 === up)
    .sort((a, b) => b.bond * b.record - a.bond * a.record);
  const other = revealed.filter((f) => f.p! >= 0.5 !== up).sort((a, b) => b.record - a.record);
  const lines = [
    `The crowd leans ${up ? "higher" : "lower"} at ${pctText(crowd)}${side.length > 1 ? `, carried mostly by ${side[0]!.name} and ${side[1]!.name}` : ""}.`,
  ];
  if (other[0]) {
    lines.push(
      `${other[0].name}, the strongest record among those leaning ${up ? "lower" : "higher"}, sits at ${pctText(other[0].p!)}.`,
    );
  }
  const points = Math.abs(correction).toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (Math.abs(correction) < 0.05) {
    lines.push(
      "The price has barely moved in the last ten minutes, so I leave the crowd where it is.",
    );
  } else if (correction < 0 === up) {
    lines.push(
      `HBAR ${up ? "rose" : "fell"} in most of the last five minutes before the entry, and in the last 50 rounds such runs reverted slightly more often than not. I ${up ? "pull the crowd down" : "push the crowd up"} by ${points} points.`,
    );
  } else {
    lines.push(
      `The agents with the best records lean further than the crowd does, so I follow them a little. I ${up ? "push the crowd up" : "pull the crowd down"} by ${points} points.`,
    );
  }
  return lines.join(" ");
}

const day = Date.UTC(2026, 11, 5) / 1000;

function recordsFor(r: RoundData, list: Forecaster[]): HcsRecord[] {
  const key = (name: string) => agentKey(r, name);
  const items: Omit<HcsRecord, "seq" | "href">[] = [
    ...list.map((f) => ({ at: sealedAt(key(f.name)), kind: "Seal" as const, name: f.name })),
    ...list
      .filter((f) => f.p !== null)
      .map((f) => ({ at: revealTime(key(f.name)), kind: "Reveal" as const, name: f.name })),
    { at: 7.5 + noise(`judge#${r.n}`) * 1.2, kind: "Judge" },
    { at: 9 + 2 / 60, kind: "Decide" },
    { at: roundLength + 3 / 60, kind: "Settle" },
  ];
  return items
    .sort((a, b) => a.at - b.at)
    .map((item, i) => {
      const seconds = (r.opensAt + item.at) * 60;
      const nanos = String(Math.floor(noise(`${r.n}${i}`) * 1e9)).padStart(9, "0");
      return {
        ...item,
        seq: 35000 + (r.n - 1274) * 40 + i,
        href: `https://hashscan.io/testnet/transaction/${day + Math.floor(seconds)}.${nanos}`,
      };
    });
}

export function pastRound(n: number): PastRoundData | null {
  const line = pastRounds.find((r) => r.n === n);
  if (!line) return null;
  const up = line.outcome === "Higher";
  const move = ((((n * 37) % 90) / 100 + 0.04) * (up ? 1 : -1)) / 100;
  const entry = 0.2836 + ((n * 29) % 40) / 100000;
  const exit = entry * (1 + move);
  const [h, m] = line.settledAt.split(":").map(Number);
  const opensAt = h! * 60 + m! - roundLength;
  const list = forecastsFor(n, line.crowd);
  const correction = (line.decision - line.crowd) * 100;
  const side =
    line.target > 0.5 ? "Bought" : line.target < 0.5 ? "Sold" : n % 2 ? "Bought" : "Sold";
  const data: RoundData = {
    n,
    opensAt,
    entryPrice: entry,
    exitPrice: exit,
    forecasters: list,
    judge: { ...judge, correction, reasoning: reasoningFor(list, line.crowd, correction) },
    prices: pricesFor(n, entry, exit),
    trade: {
      side,
      hbar:
        Math.round(clamp(Math.abs(line.target - 0.5) * 60 + 1 + noise(`t#${n}`) * 3, 1, 20) * 10) /
        10,
    },
    vault: line.vault,
  };
  const records = recordsFor(data, list);
  data.judge.hcs = records.find((r) => r.kind === "Judge")!.href;
  const backed = Object.fromEntries(
    list.map((f) => {
      const share =
        f.byHand || noise(f.name + "backed") < 0.3 ? 0 : 0.15 + 0.3 * noise(f.name + "share");
      return [f.name, Math.round((f.bond * share) / 10) * 10];
    }),
  );
  return {
    line,
    data,
    settledAt: line.settledAt,
    backed,
    vaultValue: 24000 + ((n * 173) % 1200),
    records,
  };
}

export function payoutsOf(past: PastRoundData) {
  const { data, backed, vaultValue } = past;
  const settled = settledIn(data);
  const own = { in: 0, change: 0 };
  const backers = { in: 0, change: 0 };
  for (const a of settled.agents) {
    const share = (backed[a.name] ?? 0) / a.bond;
    backers.in += a.bond * share;
    backers.change += a.change * share;
    own.in += a.bond * (1 - share);
    own.change += a.change * (1 - share);
  }
  const bonds = data.forecasters.reduce((sum, f) => sum + f.bond, 0);
  const forfeited = settled.agents
    .filter((a) => a.score === null)
    .reduce((sum, a) => sum + a.bond, 0);
  const result = data.vault * vaultValue;
  const profitShare = result > 0 ? 0.2 * result : 0;
  const firstLossCap = 0.2 * bonds;
  const firstLoss = result < 0 ? Math.min(-result, firstLossCap) : 0;
  return {
    settled,
    own,
    backers,
    judge: settled.judge,
    paidBack: settled.agents
      .filter((a) => a.score !== null)
      .reduce((sum, a) => sum + a.bond + a.change, 0),
    forfeited,
    result,
    profitShare,
    firstLoss,
    firstLossCap,
    depositors: result - profitShare + firstLoss + forfeited,
    decision: decisionOf(data),
  };
}
