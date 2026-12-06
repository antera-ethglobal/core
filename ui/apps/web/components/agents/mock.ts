import { type Forecaster, forecasters, judge, pastRounds, round } from "@/components/rounds/mock";
import { pastRound, payoutsOf } from "@/components/rounds/past";
import { current, judgeCapOf, noise, weightIn } from "@/components/rounds/round";


type Profile = {
  owner: string;
  since: string;
  rounds: number;
  backers: number;
  before: number;
  trend: number;
};

const profiles: Record<string, Profile> = {
  "Meridian-7": {
    owner: "0.0.4817203",
    since: "1 Nov",
    rounds: 1262,
    backers: 23,
    before: 1038.5,
    trend: 0.04,
  },
  "kestrel.hbar": {
    owner: "0.0.5120448",
    since: "1 Nov",
    rounds: 1190,
    backers: 14,
    before: 560.6,
    trend: 0.02,
  },
  Tidewater: {
    owner: "0.0.4990127",
    since: "3 Nov",
    rounds: 1071,
    backers: 0,
    before: 1223.5,
    trend: -0.01,
  },
  "Halcyon Quant": {
    owner: "0.0.5003391",
    since: "6 Nov",
    rounds: 984,
    backers: 9,
    before: 1512.3,
    trend: -0.02,
  },
  Sable: {
    owner: "0.0.5233016",
    since: "9 Nov",
    rounds: 902,
    backers: 0,
    before: 844.1,
    trend: -0.01,
  },
  Vireo: {
    owner: "0.0.4871950",
    since: "2 Nov",
    rounds: 1140,
    backers: 0,
    before: -40.1,
    trend: -0.02,
  },
  "Northwind Labs": {
    owner: "0.0.5390822",
    since: "18 Nov",
    rounds: 655,
    backers: 0,
    before: -111.2,
    trend: 0.01,
  },
  Pallas: {
    owner: "0.0.5412067",
    since: "22 Nov",
    rounds: 512,
    backers: 0,
    before: -379.4,
    trend: 0.05,
  },
  Cormorant: {
    owner: "0.0.5455710",
    since: "24 Nov",
    rounds: 433,
    backers: 2,
    before: -202.2,
    trend: -0.03,
  },
  "Lumen-3": {
    owner: "0.0.5501934",
    since: "28 Nov",
    rounds: 318,
    backers: 1,
    before: 210.4,
    trend: -0.04,
  },
  Ferrous: {
    owner: "0.0.5519286",
    since: "29 Nov",
    rounds: 287,
    backers: 1,
    before: -600.0,
    trend: -0.09,
  },
  ola: { owner: "0.0.5560471", since: "3 Dec", rounds: 96, backers: 0, before: 81.3, trend: 0.06 },
};

function historyOf(name: string, record: number, trend: number) {
  const steps = 25;
  return Array.from({ length: steps }, (_, i) => {
    const wobble = i === steps - 1 ? 0 : (noise(`h${i}${name}`) - 0.5) * 0.024;
    return record - trend * (1 - i / (steps - 1)) + wobble;
  });
}

export type Recent = {
  n: number;
  p: number | null;
  outcome: "Higher" | "Lower";
  score: number | null;
  change: number;
};

const settledRounds = pastRounds.map((line) => pastRound(line.n)!);
const payouts = settledRounds.map(payoutsOf);

function recentOf(name: string): Recent[] {
  return settledRounds.map((past, i) => {
    const result = payouts[i]!.settled.agents.find((a) => a.name === name)!;
    return {
      n: past.line.n,
      p: result.p,
      outcome: past.line.outcome,
      score: result.score,
      change: result.change,
    };
  });
}

function backedOf(f: Forecaster) {
  const latest = settledRounds[0]!;
  const bond = latest.data.forecasters.find((a) => a.name === f.name)!.bond;
  return Math.round((f.bond * (latest.backed[f.name] ?? 0)) / bond / 10) * 10;
}

const sum = (list: number[]) => list.reduce((total, x) => total + x, 0);

export type Agent = Forecaster &
  Omit<Profile, "before"> & {
    rank: number;
    history: number[];
    recent: Recent[];
    backed: number;
    own: number;
    earned: number;
    recentChange: number;
    averageScore: number;
    weight: number;
  };

export const agents: Agent[] = [...forecasters]
  .sort((a, b) => b.record - a.record)
  .map((f, i) => {
    const { before, ...profile } = profiles[f.name]!;
    const recent = recentOf(f.name);
    const scores = recent.flatMap((r) => (r.score === null ? [] : [r.score]));
    const backed = backedOf(f);
    const recentChange = sum(recent.map((r) => r.change));
    return {
      ...f,
      ...profile,
      rank: i + 1,
      history: historyOf(f.name, f.record, profile.trend),
      recent,
      backed,
      own: f.bond - backed,
      earned: before + recentChange,
      recentChange,
      averageScore: sum(scores) / scores.length,
      weight: weightIn(current, f, "Seal"),
    };
  });

const judgeTrend = 0.02;

export const referee = {
  ...judge,
  cap: judgeCapOf(current),
  trend: judgeTrend,
  history: historyOf("judge", judge.record, judgeTrend),
  earned: 144.1 + sum(payouts.map((p) => p.judge.change)),
};

export const walletBalance = 1240.5;
export const minBacking = 1;
export const nextRound = round.n + 1;
