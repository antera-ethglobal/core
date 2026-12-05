"use client";

import { useEffect, useState } from "react";
import { fetchPriceHistory } from "../lib/rounds";
import { brier, crowdOf } from "../lib/rules";
import { ForecastField } from "./viz/ForecastField";
import { PriceTrace } from "./viz/PriceTrace";
import { RoundClock } from "./viz/RoundClock";
import { ScoreChart } from "./viz/ScoreChart";

const JUDGE = "judge";
const SEGMENT_OF = { seal: "seal", reveal: "reveal", blend: "judge", decide: "judge", hold: "wait", settle: "wait" };
export const CLOCK_MARKS = ["Hedera calls decide() after Judge", "Hedera calls settle() after Wait"];

export function segmentsOf(rules, blendSec) {
  return [
    { key: "seal", label: "Seal", sec: rules.commitSec },
    { key: "reveal", label: "Reveal", sec: rules.revealSec },
    { key: "judge", label: "Judge", sec: blendSec },
    { key: "wait", label: "Wait", sec: rules.horizonSec },
  ];
}

function spanOf(s, key) {
  const decidedAt = s.settleAfter - s.rules.horizonSec;
  const spans = { seal: [s.commitEnd - s.rules.commitSec, s.commitEnd], reveal: [s.commitEnd, s.revealEnd], judge: [s.revealEnd, s.decideAt], wait: [decidedAt, s.settleAfter] };
  return spans[key];
}

export function LiveClock({ s, stage, now }) {
  const key = SEGMENT_OF[stage.key];
  const [from, to] = key ? spanOf(s, key) : [0, 1];
  const progress = Math.min(1, Math.max(0, (now - from) / (to - from || 1)));
  return <RoundClock segments={segmentsOf(s.rules, s.decideAt - s.revealEnd)} active={key} progress={progress} marks={CLOCK_MARKS} />;
}

export function LiveField({ s }) {
  const players = s.agents.filter((a) => a.sealed && a.name !== JUDGE);
  const judge = s.agents.find((a) => a.name === JUDGE);
  const current = s.rounds[0];
  const decided = s.phase >= 2 && current?.blend;
  const revealed = players.filter((a) => a.revealed).map((a) => ({ prob: a.prob, bond: a.bond, rep: a.reputation }));
  if (players.length === 0) return <div className="inset mono">No forecast sealed in this round yet.</div>;
  return (
    <ForecastField
      rows={players.map((a) => ({ name: a.name, prob: a.prob, bond: a.bond, rep: a.reputation, weight: a.bond * a.reputation }))}
      crowd={decided ? current.blend.crowd : revealed.length ? crowdOf(revealed) : null}
      crowdLabel={decided ? "crowd" : "crowd so far"}
      judge={decided ? current.blend.judge : judge?.revealed ? judge.prob : null}
      final={decided ? current.consensus : null}
      threshold={s.rules.threshold}
    />
  );
}

export function scoreRows(rounds) {
  return rounds
    .filter((r) => r.phase === 3 && r.blend)
    .reverse()
    .map((r) => ({ id: r.id, up: r.up, crowd: brier(r.blend.crowd, r.up), judge: r.blend.judge === null ? null : brier(r.blend.judge, r.up), final: brier(r.consensus, r.up) }));
}

export function LiveScores({ s }) {
  const rows = scoreRows(s.rounds);
  if (rows.length < 2) return null;
  return <ScoreChart rows={rows} />;
}

function usePriceHistory(latestAt) {
  const [points, setPoints] = useState([]);
  useEffect(() => {
    fetchPriceHistory(40).then(setPoints).catch(() => {});
  }, [latestAt]);
  return points;
}

export function LivePrice({ s }) {
  const points = usePriceHistory(s.priceAt);
  const current = s.rounds[0];
  const hold = s.phase === 2 && current ? { id: current.id, from: s.settleAfter - s.rules.horizonSec, to: s.settleAfter, entry: current.entryPrice } : null;
  return <PriceTrace points={points} hold={hold} />;
}
