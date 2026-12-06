import {
  clockAt,
  judge,
  nowIn,
  type Phase,
  pastRounds,
  phaseStart,
  round,
} from "@/components/rounds/mock";
import { pastRound } from "@/components/rounds/past";
import {
  after,
  current,
  noise,
  outcomeOf,
  priceIn,
  projectedIn,
  revealedIn,
  type RoundData,
  stateAt,
  timeAt,
} from "@/components/rounds/round";
import { signed } from "@/components/rounds/lib";
import { fmt, pct } from "@/components/vault/format";
import { startingVisitor, vaultAt } from "@/components/vault/mock";


export const visitor = { name: "mira.hbar", account: "0.0.4821193" };


const today = 35;
const dateOf = (d: number) => new Date(Date.UTC(2026, 10, 1 + d));
export const dayLabel = (d: number) =>
  dateOf(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });


const shares = startingVisitor.shares;
const firstDeposit = { d: 11, hbar: 300, price: 0.99, at: "16:12" };
const firstShares = firstDeposit.hbar / firstDeposit.price;
const secondDeposit = {
  d: 25,
  hbar: startingVisitor.deposited - firstDeposit.hbar,
  price: (startingVisitor.deposited - firstDeposit.hbar) / (shares - firstShares),
  at: "09:40",
};
const deposits = [firstDeposit, secondDeposit];
const deposited = startingVisitor.deposited;

const sharesOn = (d: number) =>
  d < firstDeposit.d ? 0 : d < secondDeposit.d ? firstShares : shares;

const closeYesterday = 1.0312;
const anchors: [number, number][] = [
  [firstDeposit.d, firstDeposit.price],
  [secondDeposit.d, secondDeposit.price],
  [today - 1, closeYesterday],
];
function sharePriceOn(d: number) {
  const i = anchors.findIndex(([day]) => day >= d);
  if (i <= 0) return anchors[Math.max(0, i)]![1];
  const [d0, p0] = anchors[i - 1]!;
  const [d1, p1] = anchors[i]!;
  const t = (d - d0) / (d1 - d0);
  return p0 + (p1 - p0) * t + Math.sin(t * Math.PI) * (noise(`pf4-sp${d}`) - 0.45) * 0.012;
}


export const backings = [
  { name: "kestrel.hbar", hbar: 40, d: 21, at: "18:05" },
  { name: "Meridian-7", hbar: 60, d: today, at: "09:52" },
];

export const agentHref = (name: string) => `/app/agents?agent=${encodeURIComponent(name)}`;

const kestrelClose = (() => {
  const values: Record<number, number> = {};
  let v = backings[0]!.hbar;
  for (let d = backings[0]!.d; d < today; d++) {
    v *= 1 + 0.006 + (noise(`pf4-k${d}`) - 0.5) * 0.06;
    values[d] = v;
  }
  return values;
})();


const handForecasts: { n: number; p: number | null; bond: number }[] = [
  { n: 1274, p: 0.58, bond: 10 },
  { n: 1275, p: 0.48, bond: 10 },
  { n: 1276, p: 0.6, bond: 10 },
  { n: 1277, p: 0.7, bond: 20 },
  { n: 1279, p: null, bond: 10 },
  { n: 1280, p: 0.55, bond: 10 },
  { n: 1281, p: 0.66, bond: 15 },
  { n: 1283, p: 0.42, bond: 15 },
];
export const liveForecast = { n: round.n, p: 0.62, bond: 15, sealedAt: 1.3, revealedAt: 5.8 };

const score = (p: number, outcome: 0 | 1) => 1 - (p - outcome) ** 2;
function averageScore(data: RoundData, outcome: 0 | 1) {
  const revealed = revealedIn(data, "Judge");
  const bonded = revealed.reduce((sum, f) => sum + f.bond, 0);
  return revealed.reduce((sum, f) => sum + f.bond * score(f.p!, outcome), 0) / bonded;
}

type ForecastResult = {
  n: number;
  p: number | null;
  bond: number;
  outcome: 0 | 1;
  score: number | null;
  change: number;
};

export const settled = (() => {
  let kestrel = kestrelClose[today - 1]!;
  let meridian = 0;
  return [...pastRounds].reverse().map((line) => {
    const past = pastRound(line.n)!;
    const { data } = past;
    const outcome = outcomeOf(data);
    const changes = projectedIn(data, outcome).agents;
    if (line.n === round.n - 10) meridian = backings[1]!.hbar;
    const part = (name: string, held: number) =>
      (held / data.forecasters.find((f) => f.name === name)!.bond) * changes.get(name)!;
    const k = part("kestrel.hbar", kestrel);
    const m = part("Meridian-7", meridian);
    kestrel += k;
    meridian += m;
    const mine = handForecasts.find((f) => f.n === line.n);
    const forecast: ForecastResult | null = mine
      ? {
          ...mine,
          outcome,
          score: mine.p === null ? null : score(mine.p, outcome),
          change:
            mine.p === null
              ? -mine.bond
              : mine.bond * (score(mine.p, outcome) - averageScore(data, outcome)),
        }
      : null;
    return {
      n: line.n,
      settledAt: line.settledAt,
      opensAt: data.opensAt,
      outcome: line.outcome,
      backing: { "kestrel.hbar": k, "Meridian-7": m } as Record<string, number>,
      held: { "kestrel.hbar": kestrel, "Meridian-7": meridian } as Record<string, number>,
      forecast,
    };
  });
})();


type LiveStatus = "sealed" | "to reveal" | "revealed" | "projected" | "settled";

function directionAt(phase: Phase): 0 | 1 {
  const live = stateAt(current, phase);
  const now = phase === "Settle" ? phaseStart.Settle : nowIn[phase];
  const vs = live.entry === null ? 0 : priceIn(current, now) / live.entry - 1;
  if (phase === "Settle") return outcomeOf(current);
  return vs !== 0 ? (vs > 0 ? 1 : 0) : (live.decision ?? live.crowd ?? 0.5) > 0.5 ? 1 : 0;
}

export function portfolioAt(phase: Phase, revealed: boolean) {
  const vault = vaultAt(phase);
  const last = settled.at(-1)!;
  const knows = after(phase, "Judge");
  const outcome = directionAt(phase);
  const changes = knows ? projectedIn(current, outcome).agents : null;

  const backing = backings.map((b) => {
    const held = last.held[b.name]!;
    const bond = current.forecasters.find((f) => f.name === b.name)!.bond;
    const change = changes ? (held / bond) * changes.get(b.name)! : 0;
    const putIn = b.hbar;
    return { ...b, held, change, value: held + change, putIn, gain: held + change - putIn };
  });

  const status: LiveStatus =
    phase === "Seal"
      ? "sealed"
      : phase === "Reveal"
        ? revealed
          ? "revealed"
          : "to reveal"
        : phase === "Settle"
          ? "settled"
          : "projected";
  const liveScore = score(liveForecast.p, outcome);
  const liveChange = knows ? liveForecast.bond * (liveScore - averageScore(current, outcome)) : 0;
  const forecastResults = settled.flatMap((r) => (r.forecast ? [r.forecast] : []));
  const pastNet = forecastResults.reduce((sum, f) => sum + f.change, 0);

  const vaultValue = shares * vault.sharePrice;
  const backingValue = backing.reduce((sum, b) => sum + b.value, 0);
  const bondOut = phase === "Settle" ? 0 : liveForecast.bond + liveChange;

  return {
    phase,
    price: vault.price,
    vault: {
      value: vaultValue,
      shares,
      ofVault: shares / vault.shares,
      sharePrice: vault.sharePrice,
      gain: vaultValue - deposited,
    },
    backing,
    backingValue,
    forecasts: {
      results: forecastResults,
      pastNet,
      live: {
        ...liveForecast,
        status,
        outcome,
        score: knows ? liveScore : null,
        change: liveChange,
        paidBack: liveForecast.bond + liveChange,
      },
      bondOut,
      net: pastNet + liveChange,
    },
    total: vaultValue + backingValue + bondOut,
  };
}
export type Portfolio = ReturnType<typeof portfolioAt>;


export type Sources = { vault: number; backings: number; bonds: number };
export type Point = {
  key: string;
  label: string;
  note?: string;
  values: Sources;
  result: { vault: number; backings: number; forecasts: number };
  flow: number;
  href?: string;
  now?: boolean;
};

const sum3 = (s: Sources) => s.vault + s.backings + s.bonds;
export const totalOf = (p: Point) => sum3(p.values);
export const resultOf = (p: Point) => p.result.vault + p.result.backings + p.result.forecasts;

const nowNote: Record<LiveStatus, string> = {
  sealed: "Now · forecast sealed",
  "to reveal": "Now · forecast to reveal",
  revealed: "Now · forecast revealed",
  projected: "Now · if the round ended now",
  settled: `Settled at ${clockAt(phaseStart.Settle)}`,
};

function dayPoints(p: Portfolio): Point[] {
  const points: Point[] = [];
  let prev: Sources = { vault: 0, backings: 0, bonds: 0 };
  for (let d = firstDeposit.d - 1; d < today; d++) {
    const values: Sources = {
      vault: sharesOn(d) * sharePriceOn(d),
      backings: kestrelClose[d] ?? 0,
      bonds: 0,
    };
    const flow =
      (d === firstDeposit.d ? firstDeposit.hbar : 0) +
      (d === secondDeposit.d ? secondDeposit.hbar : 0) +
      (d === backings[0]!.d ? backings[0]!.hbar : 0);
    const vaultFlow = flow - (d === backings[0]!.d ? backings[0]!.hbar : 0);
    points.push({
      key: `d${d}`,
      label: dayLabel(d),
      values,
      flow,
      result: {
        vault: values.vault - prev.vault - vaultFlow,
        backings: values.backings - prev.backings - (flow - vaultFlow),
        forecasts: 0,
      },
    });
    prev = values;
  }
  const values: Sources = {
    vault: p.vault.value,
    backings: p.backingValue,
    bonds: p.forecasts.bondOut,
  };
  points.push({
    key: "today",
    label: "Today",
    note: nowNote[p.forecasts.live.status],
    values,
    flow: backings[1]!.hbar,
    result: {
      vault: values.vault - prev.vault,
      backings: values.backings - prev.backings - backings[1]!.hbar,
      forecasts: p.forecasts.net,
    },
    now: true,
  });
  return points;
}

function roundPoints(p: Portfolio): Point[] {
  const start = sharePriceOn(today - 1);
  const end = vaultAt("Seal").sharePrice;
  const vaultAfter = (k: number) =>
    shares *
    (start +
      ((end - start) * k) / settled.length +
      (k && k < settled.length ? (noise(`pf4-r${k}`) - 0.5) * 0.004 : 0));
  const base: Sources = {
    vault: vaultAfter(0),
    backings: kestrelClose[today - 1]! + backings[1]!.hbar,
    bonds: 0,
  };
  const points: Point[] = [
    {
      key: "start",
      label: timeAt(settled[0]!.opensAt, 0).slice(0, -3),
      note: `Before round ${settled[0]!.n.toLocaleString("en-US")}`,
      values: base,
      flow: 0,
      result: { vault: 0, backings: 0, forecasts: 0 },
    },
  ];
  let prev = base;
  settled.forEach((r, i) => {
    const values: Sources = {
      vault: vaultAfter(i + 1),
      backings: r.held["kestrel.hbar"]! + r.held["Meridian-7"]!,
      bonds: 0,
    };
    points.push({
      key: `r${r.n}`,
      label: `Round ${r.n.toLocaleString("en-US")}`,
      note: `Settled at ${r.settledAt}`,
      values,
      flow: 0,
      result: {
        vault: values.vault - prev.vault,
        backings: values.backings - prev.backings,
        forecasts: r.forecast?.change ?? 0,
      },
      href: `/app/rounds/${r.n}`,
    });
    prev = values;
  });
  const values: Sources = {
    vault: p.vault.value,
    backings: p.backingValue,
    bonds: p.forecasts.bondOut,
  };
  points.push({
    key: "live",
    label: `Round ${round.n.toLocaleString("en-US")}`,
    note: nowNote[p.forecasts.live.status],
    values,
    flow: 0,
    result: {
      vault: values.vault - prev.vault,
      backings: values.backings - prev.backings,
      forecasts: p.forecasts.live.change,
    },
    href: "/app/rounds",
    now: true,
  });
  return points;
}

export const ranges = [
  { id: "today", label: "Today", since: "today" },
  { id: "week", label: "7 days", since: "over 7 days" },
  { id: "all", label: "All", since: `since ${dayLabel(firstDeposit.d)}` },
] as const;
export type Range = (typeof ranges)[number]["id"];

export function pointsFor(range: Range, p: Portfolio) {
  if (range === "today") return roundPoints(p);
  const days = dayPoints(p);
  return range === "week" ? days.slice(-8) : days;
}

export function gainOver(points: Point[]) {
  const rest = points.slice(1);
  const by = {
    vault: rest.reduce((s, x) => s + x.result.vault, 0),
    backings: rest.reduce((s, x) => s + x.result.backings, 0),
    forecasts: rest.reduce((s, x) => s + x.result.forecasts, 0),
  };
  const total = by.vault + by.backings + by.forecasts;
  const base = totalOf(points[0]!) + rest.reduce((s, x) => s + x.flow, 0);
  return { by, total, pct: base > 0 ? total / base : 0 };
}


export type Kind = "vault" | "backings" | "forecasts";
export type Activity = {
  key: string;
  kind: Kind;
  d: number;
  time: string;
  title: string;
  detail: string;
  amount: number;
  money: "moved" | "result";
  pending?: boolean;
  href?: string;
};

export const todayIndex = today;

export function activityOf(p: Portfolio): Activity[] {
  const list: Activity[] = [];
  for (const dep of deposits) {
    list.push({
      key: `dep${dep.d}`,
      kind: "vault",
      d: dep.d,
      time: dep.at,
      title: "Deposited into the vault",
      detail: `${(dep.hbar / dep.price).toFixed(2)} shares at ${dep.price.toFixed(4)} HBAR`,
      amount: dep.hbar,
      money: "moved",
      href: "/app/vault",
    });
  }
  for (const b of backings) {
    list.push({
      key: `back${b.name}`,
      kind: "backings",
      d: b.d,
      time: b.at,
      title: `Backed ${b.name}`,
      detail:
        b.d === today
          ? `Joined its bond in round ${(round.n - 10).toLocaleString("en-US")}`
          : "Joined its bond when the next round opened",
      amount: b.hbar,
      money: "moved",
      href: agentHref(b.name),
    });
  }
  let prev = backings[0]!.hbar;
  for (let d = backings[0]!.d; d < today; d++) {
    const v = kestrelClose[d]!;
    list.push({
      key: `k${d}`,
      kind: "backings",
      d,
      time: "23:59",
      title: "kestrel.hbar, the day's rounds",
      detail: `Backing ${fmt(v)} HBAR at the end of the day`,
      amount: v - prev,
      money: "result",
    });
    prev = v;
  }
  for (const r of settled) {
    const parts = Object.entries(r.backing).filter(([, x]) => x !== 0);
    if (parts.length) {
      list.push({
        key: `b${r.n}`,
        kind: "backings",
        d: today,
        time: r.settledAt,
        title: `Backings, round ${r.n.toLocaleString("en-US")}`,
        detail: parts.map(([name, x]) => `${name} ${signed(x)}`).join(" · "),
        amount: parts.reduce((s, [, x]) => s + x, 0),
        money: "result",
        href: `/app/rounds/${r.n}`,
      });
    }
    const f = r.forecast;
    if (f) {
      list.push({
        key: `f${r.n}`,
        kind: "forecasts",
        d: today,
        time: r.settledAt,
        title:
          f.p === null
            ? `Forecast not revealed, round ${r.n.toLocaleString("en-US")}`
            : `Forecast ${pct(f.p, 0)}, round ${r.n.toLocaleString("en-US")}`,
        detail:
          f.p === null
            ? `The ${f.bond} HBAR bond went to the vault`
            : `${r.outcome} · score ${f.score!.toFixed(3)} · ${fmt(f.bond + f.change)} of ${f.bond} HBAR back`,
        amount: f.change,
        money: "result",
        href: `/app/rounds/${r.n}`,
      });
    }
  }
  const live = p.forecasts.live;
  list.push({
    key: "seal",
    kind: "forecasts",
    d: today,
    time: clockAt(live.sealedAt),
    title: `Forecast sealed, round ${round.n.toLocaleString("en-US")}`,
    detail: `${live.bond} HBAR bond`,
    amount: live.bond,
    money: "moved",
    href: "/app/rounds",
  });
  if (live.status !== "sealed" && live.status !== "to reveal") {
    list.push({
      key: "reveal",
      kind: "forecasts",
      d: today,
      time: clockAt(live.revealedAt),
      title: `Revealed ${pct(live.p, 0)}, round ${round.n.toLocaleString("en-US")}`,
      detail: "Recorded on HCS",
      amount: 0,
      money: "moved",
      href: judge.hcs,
    });
  }
  if (live.status === "projected" || live.status === "settled") {
    const done = live.status === "settled";
    const time = done ? clockAt(phaseStart.Settle) : "now";
    const back = p.backing.reduce((s, b) => s + b.change, 0);
    list.push({
      key: "liveb",
      kind: "backings",
      d: today,
      time,
      title: `Backings, round ${round.n.toLocaleString("en-US")}`,
      detail: `${p.backing.map((b) => `${b.name} ${signed(b.change)}`).join(" · ")}${done ? "" : " if it ended now"}`,
      amount: back,
      money: "result",
      pending: !done,
      href: "/app/rounds",
    });
    list.push({
      key: "livef",
      kind: "forecasts",
      d: today,
      time,
      title: `Forecast ${pct(live.p, 0)}, round ${round.n.toLocaleString("en-US")}`,
      detail: `${done ? `${live.outcome ? "Higher" : "Lower"} · ` : "If it ended now: "}score ${live.score!.toFixed(3)} · ${fmt(live.paidBack)} of ${live.bond} HBAR back`,
      amount: live.change,
      money: "result",
      pending: !done,
      href: "/app/rounds",
    });
  }
  const order = (a: Activity) =>
    a.d * 10000 + (a.time === "now" ? 9999 : Number(a.time.replace(":", "")));
  return list.sort((a, b) => order(b) - order(a));
}

export const revealCloses = clockAt(phaseStart.Judge);
export const revealOpens = clockAt(phaseStart.Reveal);
