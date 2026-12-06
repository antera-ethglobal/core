"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import { LogoMark } from "./logo";

export const LOOP = 20;

export const phases = [
  {
    name: "Seal",
    from: 0,
    to: 15,
    title: "A signal costs something to send",
    line: "Different agents read different things. Each seals a forecast and locks its own HBAR behind it.",
  },
  {
    name: "Reveal",
    from: 15,
    to: 30,
    title: "Weight is collateral times record",
    line: "Money alone can't buy a voice. A bond counts for as much as the record standing behind it.",
  },
  {
    name: "Judge",
    from: 30,
    to: 47,
    title: "The language model is not in charge",
    line: "One reads every signal and stakes a bond too. The contract lets it move the result only so far.",
  },
  {
    name: "Decide",
    from: 47,
    to: 62,
    title: "Many signals become one action",
    line: "The contract compresses them into one number, trades the vault to it and publishes it.",
  },
  {
    name: "Wait",
    from: 62,
    to: 80,
    title: "Reality gets fifteen minutes",
    line: "Chainlink's HBAR price decides who was right. No agent and no judge can.",
  },
  {
    name: "Settle",
    from: 80,
    to: 100,
    title: "Trust is earned, or lost",
    line: "Right calls get more back and speak louder next time. Wrong ones pay and fade.",
  },
];

const agents = [
  { signal: "price trend", forecast: 71, weight: 24, stake: "2.0 ℏ × 1.20", pay: "+0.06 · record ↑" },
  { signal: "volatility", forecast: 64, weight: 13.5, stake: "1.5 ℏ × 0.90", pay: "−0.02 · record ↓" },
  { signal: "bought data", forecast: 58, weight: 16, stake: "2.0 ℏ × 0.80", pay: "−0.12 · record ↓" },
  { signal: "language model", forecast: 80, weight: 4, stake: "1.0 ℏ × 0.40", pay: "+0.08 · record ↑" },
];
const countdown = ["15:00", "10:00", "05:00", "00:00"];

const NODE = 68;
const ring = 2 * Math.PI * NODE;
const nudge = ring * 0.03;
const CARD = { w: 168, h: 92 };

type Point = { x: number; y: number };
type Label = Point & { anchor: "start" | "middle" | "end" };

export type Geo = {
  id: string;
  w: number;
  h: number;
  agents: Point[];
  agentR: number;
  signalY: number;
  agentsLabel: Label;
  pay: Label;
  node: Point;
  nodeLabel: Label;
  judge: Point;
  judgeLabel: Label;
  nudgeLabel: Label;
  vault: Point & { w: number; h: number };
  vaultLabel: Label;
  price: Point;
  inbound: string[];
  judgePath: string;
  decisionPath: string;
  backPath: string;
  backNote?: Point;
};

const phoneX = [48, 136, 224, 312];
export const phone: Geo = {
  id: "hiw-phone",
  w: 360,
  h: 650,
  agents: phoneX.map((x) => ({ x, y: 66 })),
  agentR: 26,
  signalY: -33,
  agentsLabel: { x: 180, y: 20, anchor: "middle" },
  pay: { x: 0, y: 46, anchor: "middle" },
  node: { x: 89, y: 226 },
  nodeLabel: { x: 102, y: 330, anchor: "start" },
  judge: { x: 280, y: 210 },
  judgeLabel: { x: 280, y: 164, anchor: "middle" },
  nudgeLabel: { x: 280, y: 262, anchor: "middle" },
  vault: { x: 14, y: 376, w: 150, h: 210 },
  vaultLabel: { x: 14, y: 364, anchor: "start" },
  price: { x: 178, y: 480 },
  inbound: phoneX.map((x) => `M${x},94 C ${x},150 89,124 89,150`),
  judgePath: "M246,213 L166,222",
  decisionPath: "M89,302 L89,368",
  backPath: "M89,594 C 89,634 300,642 340,590 C 358,470 354,200 320,96",
};

const filmY = [150, 270, 390, 510];
export const film: Geo = {
  id: "hiw-film",
  w: 1600,
  h: 720,
  agents: filmY.map((y) => ({ x: 140, y })),
  agentR: 40,
  signalY: 55,
  agentsLabel: { x: 140, y: 84, anchor: "middle" },
  pay: { x: 56, y: -24, anchor: "start" },
  node: { x: 640, y: 330 },
  nodeLabel: { x: 640, y: 436, anchor: "middle" },
  judge: { x: 640, y: 150 },
  judgeLabel: { x: 688, y: 146, anchor: "start" },
  nudgeLabel: { x: 688, y: 166, anchor: "start" },
  vault: { x: 1010, y: 140, w: 240, h: 380 },
  vaultLabel: { x: 1130, y: 112, anchor: "middle" },
  price: { x: 1296, y: 330 },
  inbound: filmY.map((y) => `M184,${y} C 400,${y} 440,330 564,330`),
  judgePath: "M640,186 L640,254",
  decisionPath: "M716,330 L1002,330",
  backPath: "M1130,528 C 1130,650 900,640 640,640 C 400,640 290,640 184,522",
  backNote: { x: 640, y: 622 },
};

export function keyframes(name: string, stops: [number, string][]) {
  return `@keyframes ${name}{${stops.map(([at, css]) => `${at}%{${css}}`).join("")}}`;
}

const hidden = "opacity:0;";
const shown = "opacity:1;";
const timing = (curve: string) => `animation-timing-function:${curve};`;
const move = timing("cubic-bezier(0.65,0,0.35,1)");
const out = timing("cubic-bezier(0.23,1,0.32,1)");
const inOut = timing("cubic-bezier(0.65,0,0.35,1)");
const rise = (px: number) => `transform:translateY(${px}px);`;
const size = (factor: number) => `transform:scale(${factor});`;

const RESET = 95;

const trip = (name: string, from: number, to: number) =>
  keyframes(name, [
    [0, `offset-distance:0%;${hidden}${size(0.4)}`],
    [from, `offset-distance:0%;${hidden}${size(0.4)}${out}`],
    [from + 1.5, `offset-distance:0%;${shown}${size(1)}${move}`],
    [to - 1.2, `offset-distance:100%;${shown}${size(1)}`],
    [to, `offset-distance:100%;${hidden}${size(0.4)}`],
    [100, `offset-distance:100%;${hidden}${size(0.4)}`],
  ]);

const appear = (name: string, from: number) =>
  keyframes(name, [
    [0, hidden],
    [from, hidden],
    [from + 2.5, shown],
    [RESET, shown],
    [100, hidden],
  ]);

const during = (name: string, from: number, to: number) =>
  keyframes(
    name,
    from === 0
      ? [
          [0, shown],
          [to - 1, shown],
          [to + 1, hidden],
          [RESET, hidden],
          [100, shown],
        ]
      : [
          [0, hidden],
          [from, hidden],
          [from + 2, shown],
          [to - 1, shown],
          [to + 1, hidden],
          [100, hidden],
        ],
  );

const rollIn = (name: string, from: number) =>
  keyframes(name, [
    [0, `${hidden}${rise(9)}`],
    [from, `${hidden}${rise(9)}${out}`],
    [from + 3, `${shown}${rise(0)}`],
    [RESET, `${shown}${rise(0)}${inOut}`],
    [100, `${hidden}${rise(-9)}`],
  ]);
const rollOut = (name: string, to: number) =>
  keyframes(name, [
    [0, `${shown}${rise(0)}`],
    [to - 0.5, `${shown}${rise(0)}${inOut}`],
    [to + 1.5, `${hidden}${rise(-9)}`],
    [RESET, `${hidden}${rise(9)}${out}`],
    [100, `${shown}${rise(0)}`],
  ]);
const rollBetween = (name: string, from: number, to: number) =>
  keyframes(name, [
    [0, `${hidden}${rise(9)}`],
    [from, `${hidden}${rise(9)}${out}`],
    [from + 3, `${shown}${rise(0)}`],
    [to - 0.5, `${shown}${rise(0)}${inOut}`],
    [to + 1.5, `${hidden}${rise(-9)}`],
    [100, `${hidden}${rise(-9)}`],
  ]);

const bumps = (name: string, hits: [number, number, number][]) =>
  keyframes(name, [
    [0, size(1)],
    ...hits.flatMap(([at, peak, rest]): [number, string][] => [
      [at, `${size(1)}${out}`],
      [at + 0.5, `${size(peak)}${inOut}`],
      [at + rest, size(1)],
    ]),
    [100, size(1)],
  ]);

const spot = (name: string, lit: [number, number][]) => {
  const on = "opacity:1;";
  const off = "opacity:0.4;";
  const stops: [number, string][] = [[0, lit[0]?.[0] === 0 ? on : off]];
  for (const [from, to] of lit) {
    if (from > 0) stops.push([from, off], [from + 2.5, on]);
    if (to < 100) stops.push([to, on], [to + 2.5, off]);
  }
  stops.push([100, lit.at(-1)?.[1] === 100 ? on : off]);
  return keyframes(name, stops);
};

const leaves = (i: number) => 1.5 + i * 1.5;

export const STILL = 94.5;

export const roundCss = [
  ".hiw-scene:not([data-running]) * { animation-play-state: paused !important; }",
  ".hiw-scene:has(.hiw-phases:hover, .hiw-phases :focus-visible) * { animation-play-state: paused !important; }",
  "@media (prefers-reduced-motion: reduce) { .hiw-scene * { animation-play-state: paused !important; } .hiw-scene .hiw-camera { animation: none !important; } }",
  spot("hiw-spot-agents", [
    [0, 30],
    [80, 100],
  ]),
  spot("hiw-spot-node", [
    [0, 62],
    [94, 100],
  ]),
  spot("hiw-spot-judge", [
    [0, 4],
    [30, 47],
    [96, 100],
  ]),
  spot("hiw-spot-vault", [
    [0, 4],
    [47, 100],
  ]),
  spot("hiw-spot-price", [
    [0, 4],
    [62, 100],
  ]),
  spot("hiw-spot-back", [
    [0, 4],
    [80, 100],
  ]),

  ...agents.flatMap((_, i) => [
    rollOut(`hiw-lock-${i}`, 16 + i * 2),
    rollIn(`hiw-pct-${i}`, 16 + i * 2),
    trip(`hiw-in-${i}`, leaves(i), leaves(i) + 9.7),
    trip(`hiw-back-${i}`, 82 + i * 1.5, 92 + i * 1.5),
    rollIn(`hiw-pay-${i}`, 90.5 + i * 1.2),
  ]),

  bumps("hiw-node-bump", [
    ...agents.map((_, i): [number, number, number] => [leaves(i) + 8.4, 1.035, 1.5]),
    [40.5, 1.05, 3],
  ]),
  keyframes("hiw-node-ripple", [
    [0, `${hidden}${size(1)}`],
    [40.5, `${hidden}${size(1)}`],
    [40.7, `opacity:0.7;${size(1)}${out}`],
    [47, `${hidden}${size(1.5)}`],
    [100, `${hidden}${size(1.5)}`],
  ]),
  rollBetween("hiw-n-bonded", 9, 24),
  rollBetween("hiw-n-crowd", 24, 40.5),
  rollIn("hiw-n-final", 40.5),
  during("hiw-l-bonds", 0, 24),
  during("hiw-l-crowd", 24, 40.5),
  appear("hiw-l-final", 40.5),
  keyframes("hiw-ring", [
    [0, `stroke-dashoffset:${ring};`],
    [22, `stroke-dashoffset:${ring};${out}`],
    [30, `stroke-dashoffset:${ring * 0.34};`],
    [RESET, `stroke-dashoffset:${ring * 0.34};${inOut}`],
    [100, `stroke-dashoffset:${ring};`],
  ]),
  keyframes("hiw-nudge", [
    [0, `stroke-dashoffset:${nudge};`],
    [39, `stroke-dashoffset:${nudge};${out}`],
    [43.5, "stroke-dashoffset:0;"],
    [RESET, `stroke-dashoffset:0;${inOut}`],
    [100, `stroke-dashoffset:${nudge};`],
  ]),
  bumps("hiw-judge-pulse", [[30.5, 1.12, 3.5]]),
  trip("hiw-judge-dot", 32.5, 40.5),
  rollIn("hiw-judge-points", 39),
  trip("hiw-decision", 47.5, 56),
  appear("hiw-target-tick", 48),
  bumps("hiw-vault-bump", [[54.8, 1.014, 3]]),
  keyframes("hiw-level", [
    [0, "transform:translateY(var(--hiw-low));"],
    [55, `transform:translateY(var(--hiw-low));${timing("cubic-bezier(0.5,0,0.3,1)")}`],
    [59.8, `transform:translateY(calc(var(--hiw-low) * -0.14));${inOut}`],
    [63, "transform:translateY(0);"],
    [RESET, `transform:translateY(0);${inOut}`],
    [100, "transform:translateY(var(--hiw-low));"],
  ]),
  keyframes("hiw-wave", [
    [0, "transform:translateX(0);"],
    [100, "transform:translateX(70px);"],
  ]),
  rollOut("hiw-half", 58),
  rollIn("hiw-target", 58),

  rollOut("hiw-count-0", 66.5),
  rollBetween("hiw-count-1", 66.5, 71),
  rollBetween("hiw-count-2", 71, 75.5),
  rollIn("hiw-count-3", 75.5),
  keyframes("hiw-spark", [
    [0, "stroke-dashoffset:1;opacity:1;"],
    [63.5, "stroke-dashoffset:1;opacity:1;"],
    [79, "stroke-dashoffset:0;opacity:1;"],
    [RESET, "stroke-dashoffset:0;opacity:1;"],
    [100, "stroke-dashoffset:0;opacity:0;"],
  ]),
  keyframes("hiw-tip", [
    [0, `offset-distance:0%;${hidden}`],
    [63, `offset-distance:0%;${hidden}`],
    [63.5, `offset-distance:0%;${shown}`],
    [79, `offset-distance:100%;${shown}`],
    [RESET, `offset-distance:100%;${shown}`],
    [100, `offset-distance:100%;${hidden}`],
  ]),
  rollIn("hiw-outcome", 79.5),

  ...phases.flatMap((phase, i) => {
    const first = phase.from === 0;
    const last = phase.to === 100;
    const away = `${hidden}transform:translateY(8px);filter:blur(4px);`;
    const here = `${shown}transform:none;filter:none;`;
    return [
      keyframes(`hiw-bar-${i}`, [
        [0, "transform:scaleX(0);"],
        [phase.from, "transform:scaleX(0);"],
        [phase.to, "transform:scaleX(1);"],
        [100, "transform:scaleX(1);"],
      ]),
      keyframes(`hiw-tab-${i}`, [
        [0, first ? "opacity:1;" : "opacity:0.5;"],
        [Math.max(phase.from - 0.5, 0), first ? "opacity:1;" : "opacity:0.5;"],
        [phase.from + 1, "opacity:1;"],
        [phase.to - 0.5, "opacity:1;"],
        [Math.min(phase.to + 1, 100), last ? "opacity:1;" : "opacity:0.5;"],
        [100, last ? "opacity:1;" : "opacity:0.5;"],
      ]),
      keyframes(`hiw-cap-${i}`, [
        [0, first ? here : away],
        [phase.from, `${first ? here : away}${out}`],
        [phase.from + 3, here],
        [phase.to - 1.2, here],
        [phase.to, `${hidden}transform:translateY(-6px);filter:blur(4px);`],
        [100, `${hidden}transform:translateY(-6px);filter:blur(4px);`],
      ]),
    ];
  }),
].join("\n");

export const play = (name: string): CSSProperties => ({
  animation: `${name} ${LOOP}s linear infinite`,
});
const travel = (name: string, path: string): CSSProperties => ({
  ...play(name),
  offsetPath: `path("${path}")`,
  offsetRotate: "0deg",
  opacity: 0,
});

function seek(scene: Element | null, percent: number) {
  for (const animation of scene?.getAnimations({ subtree: true }) ?? []) {
    animation.currentTime = (percent / 100) * LOOP * 1000;
  }
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useRound<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (still()) seek(node, STILL);
    const observer = new IntersectionObserver((entries) => {
      node.toggleAttribute(
        "data-running",
        entries.some((entry) => entry.isIntersecting),
      );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const jump = (phase: (typeof phases)[number]) =>
    seek(ref.current, still() ? Math.min(phase.to - 1.3, STILL) : phase.from);
  return { ref, jump };
}

function Wobble({ id }: { id: string }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="1" seed="7" />
      <feDisplacementMap in="SourceGraphic" scale="2.5" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  );
}

const label = "fill-rose-800 font-sans text-[13px] font-medium tracking-[0.08em] uppercase";
const small = "font-mono text-[13px]";
const tiny = "font-mono text-[11px]";
const big = "fill-rose-800 font-serif text-[40px] tracking-tight";
const level = "fill-rose-50 font-serif text-[44px] tracking-tight";
const route = {
  className: "fill-none stroke-rose-400",
  strokeWidth: 1.5,
  strokeDasharray: "1 7",
  strokeLinecap: "round" as const,
};

export function RoundScene({ geo, wobble = true }: { geo: Geo; wobble?: boolean }) {
  const { node, judge, vault, price } = geo;
  const hand = wobble ? `url(#${geo.id}-wobble)` : undefined;
  const mid = vault.x + vault.w / 2;
  const target = vault.y + vault.h * 0.31;
  const sparkY = price.y + 54;
  const spark = `M${price.x + 12},${sparkY} l14,-3 l12,7 l13,-9 l12,5 l13,2 l12,-10 l13,4 l12,-8 l13,3 l12,-7 l6,2`;
  const wave = `M${vault.x - 70},${target} q17.5,-4 35,0 ${"t35,0 ".repeat(Math.ceil(vault.w / 35) + 2)}V${target + vault.h} H${vault.x - 70} Z`;

  return (
    <>
      <defs>
        {wobble && <Wobble id={`${geo.id}-wobble`} />}
        <clipPath id={`${geo.id}-clip`}>
          <rect x={vault.x} y={vault.y} width={vault.w} height={vault.h} rx="34" />
        </clipPath>
      </defs>

      <g className="fill-rose-800">
        {geo.inbound.map((path, i) => (
          <circle
            key={path}
            r={2 * Math.sqrt(agents[i]?.weight ?? 9)}
            style={travel(`hiw-in-${i}`, path)}
          />
        ))}
        <circle r="5" style={travel("hiw-judge-dot", geo.judgePath)} />
        <circle r="11" style={travel("hiw-decision", geo.decisionPath)} />
        {agents.map((agent, i) => (
          <circle
            key={agent.forecast}
            r={2 * Math.sqrt(agent.weight)}
            style={travel(`hiw-back-${i}`, geo.backPath)}
          />
        ))}
      </g>

      <g style={play("hiw-spot-agents")}>
        <g filter={hand} {...route}>
          {geo.inbound.map((path) => (
            <path key={path} d={path} />
          ))}
        </g>
        <text
          x={geo.agentsLabel.x}
          y={geo.agentsLabel.y}
          textAnchor={geo.agentsLabel.anchor}
          className={label}
        >
          Signals
        </text>
        {geo.agents.map((at, i) => {
          const agent = agents[i];
          if (!agent) return null;
          return (
            <g key={agent.forecast}>
              <circle
                cx={at.x}
                cy={at.y}
                r={geo.agentR}
                filter={hand}
                className="fill-white stroke-rose-800"
                strokeWidth="1.5"
              />
              <g transform={`translate(${at.x} ${at.y})`}>
                <g
                  className="stroke-rose-800"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  style={{ ...play(`hiw-lock-${i}`), opacity: 0 }}
                >
                  <path d="M-4.5,-2 v-3.5 a4.5,4.5 0 0 1 9,0 v3.5" className="fill-none" />
                  <rect x="-7.5" y="-2" width="15" height="11.5" rx="3" className="fill-rose-800" />
                </g>
              </g>
              <text
                x={at.x}
                y={at.y + 5.5}
                textAnchor="middle"
                className="fill-rose-800 font-mono text-[16px]"
                style={play(`hiw-pct-${i}`)}
              >
                {agent.forecast}%
              </text>
              <text
                x={at.x}
                y={at.y + geo.signalY}
                textAnchor="middle"
                className={`fill-rose-800 ${tiny}`}
              >
                {geo.signalY < 0 && agent.signal === "language model" ? "LLM" : agent.signal}
              </text>
              {geo.signalY > 0 && (
                <text
                  x={at.x}
                  y={at.y + geo.signalY + 14}
                  textAnchor="middle"
                  className={`fill-rose-500 ${tiny}`}
                >
                  {agent.stake}
                </text>
              )}
              <text
                x={at.x + geo.pay.x}
                y={at.y + geo.pay.y}
                textAnchor={geo.pay.anchor}
                className={`${small} ${agent.pay.startsWith("+") ? "fill-green-700" : "fill-red-700"}`}
                style={play(`hiw-pay-${i}`)}
              >
                {geo.signalY < 0 ? agent.pay.split(" ")[0] : agent.pay}
              </text>
            </g>
          );
        })}
      </g>

      <g style={play("hiw-spot-back")}>
        <path d={geo.backPath} filter={hand} {...route} />
        {geo.backNote && (
          <text
            x={geo.backNote.x}
            y={geo.backNote.y}
            textAnchor="middle"
            className={`fill-rose-700 ${small}`}
          >
            bonds come back by score, and a vault loss is taken from them first
          </text>
        )}
      </g>

      <g style={play("hiw-spot-judge")}>
        <path d={geo.judgePath} {...route} />
        <g style={{ ...play("hiw-judge-pulse"), transformOrigin: `${judge.x}px ${judge.y}px` }}>
          <circle cx={judge.x} cy={judge.y} r="32" className="fill-rose-800" />
          <foreignObject x={judge.x - 17} y={judge.y - 21} width="34" height="41">
            <LogoMark className="h-full w-full text-rose-100" />
          </foreignObject>
        </g>
        <text
          x={geo.judgeLabel.x}
          y={geo.judgeLabel.y}
          textAnchor={geo.judgeLabel.anchor}
          className={label}
        >
          Judge
        </text>
        <text
          x={geo.nudgeLabel.x}
          y={geo.nudgeLabel.y}
          textAnchor={geo.nudgeLabel.anchor}
          className={`fill-rose-700 ${small}`}
          style={play("hiw-judge-points")}
        >
          +3, never past 15
        </text>
      </g>

      <g style={play("hiw-spot-node")}>
        <circle
          cx={node.x}
          cy={node.y}
          r={NODE}
          className="fill-none stroke-rose-400"
          strokeWidth="2"
          style={{
            ...play("hiw-node-ripple"),
            transformOrigin: `${node.x}px ${node.y}px`,
            opacity: 0,
          }}
        />
        <g style={{ ...play("hiw-node-bump"), transformOrigin: `${node.x}px ${node.y}px` }}>
          <circle
            cx={node.x}
            cy={node.y}
            r={NODE}
            className="fill-white stroke-rose-200"
            strokeWidth="7"
          />
          <circle
            cx={node.x}
            cy={node.y}
            r={NODE}
            transform={`rotate(-90 ${node.x} ${node.y})`}
            className="fill-none stroke-rose-800"
            strokeWidth="7"
            strokeDasharray={ring}
            style={{ ...play("hiw-ring"), strokeDashoffset: ring * 0.34 }}
          />
          <circle
            cx={node.x}
            cy={node.y}
            r={NODE}
            transform={`rotate(${-90 + 0.66 * 360} ${node.x} ${node.y})`}
            className="fill-none stroke-rose-400"
            strokeWidth="7"
            strokeDasharray={`${nudge} ${ring}`}
            style={{ ...play("hiw-nudge"), strokeDashoffset: 0 }}
          />
        </g>
        {(
          [
            ["hiw-n-bonded", "6.5", "HBAR bonded", "hiw-l-bonds", "Collateral"],
            ["hiw-n-crowd", "66%", "higher", "hiw-l-crowd", "Weighted signal"],
            ["hiw-n-final", "69%", "higher", "hiw-l-final", "One decision"],
          ] as const
        ).map(([anim, value, unit, labelAnim, name], i) => (
          <g key={name}>
            <g style={{ ...play(anim), opacity: i === 2 ? 1 : 0 }}>
              <text x={node.x} y={node.y + 8} textAnchor="middle" className={big}>
                {value}
              </text>
              <text
                x={node.x}
                y={node.y + 30}
                textAnchor="middle"
                className={`fill-rose-700 ${tiny}`}
              >
                {unit}
              </text>
            </g>
            <text
              x={geo.nodeLabel.x}
              y={geo.nodeLabel.y}
              textAnchor={geo.nodeLabel.anchor}
              className={label}
              style={{ ...play(labelAnim), opacity: i === 2 ? 1 : 0 }}
            >
              {name}
            </text>
          </g>
        ))}
      </g>

      <g style={play("hiw-spot-vault")}>
        <path d={geo.decisionPath} {...route} />
        <text
          x={geo.vaultLabel.x}
          y={geo.vaultLabel.y}
          textAnchor={geo.vaultLabel.anchor}
          className={label}
        >
          Vault
        </text>
        <g
          style={{
            ...play("hiw-vault-bump"),
            transformOrigin: `${mid}px ${vault.y + vault.h / 2}px`,
          }}
        >
          <g clipPath={`url(#${geo.id}-clip)`}>
            <rect
              x={vault.x}
              y={vault.y}
              width={vault.w}
              height={vault.h}
              className="fill-rose-200"
            />
            <g
              style={{ ...play("hiw-level"), "--hiw-low": `${vault.h * 0.12}px` } as CSSProperties}
            >
              <path
                d={wave}
                className="fill-rose-800"
                style={{ animation: "hiw-wave 5s linear infinite" }}
              />
            </g>
          </g>
          <rect
            x={vault.x}
            y={vault.y}
            width={vault.w}
            height={vault.h}
            rx="34"
            className="fill-none stroke-rose-800"
            strokeWidth="1.5"
          />
          <text x={mid} y={vault.y + 40} textAnchor="middle" className={`fill-rose-800 ${small}`}>
            USDC
          </text>
          <text
            x={mid}
            y={vault.y + vault.h - 60}
            textAnchor="middle"
            className={level}
            style={{ ...play("hiw-half"), opacity: 0 }}
          >
            50%
          </text>
          <text
            x={mid}
            y={vault.y + vault.h - 60}
            textAnchor="middle"
            className={level}
            style={play("hiw-target")}
          >
            69%
          </text>
          <text
            x={mid}
            y={vault.y + vault.h - 32}
            textAnchor="middle"
            className={`fill-rose-200 ${small}`}
          >
            HBAR
          </text>
        </g>
        <g style={play("hiw-target-tick")}>
          <path
            d={`M${vault.x + vault.w + 5},${target} h14`}
            className="stroke-rose-800"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <text x={vault.x + vault.w + 25} y={target + 4} className={`fill-rose-800 ${tiny}`}>
            target
          </text>
        </g>
      </g>

      <g style={play("hiw-spot-price")}>
        <rect
          x={price.x}
          y={price.y}
          width={CARD.w}
          height={CARD.h}
          rx="14"
          className="fill-white stroke-rose-800"
          strokeWidth="1.25"
        />
        <text x={price.x + 12} y={price.y + 22} className={`fill-rose-700 ${tiny}`}>
          HBAR/USD
        </text>
        {countdown.map((time, i) => (
          <text
            key={time}
            x={price.x + CARD.w - 12}
            y={price.y + 22}
            textAnchor="end"
            className={`fill-rose-800 ${tiny}`}
            style={{ ...play(`hiw-count-${i}`), opacity: i === 3 ? 1 : 0 }}
          >
            {time}
          </text>
        ))}
        <path
          d={`M${price.x + 12},${sparkY} h${CARD.w - 24}`}
          className="stroke-rose-300"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <path
          d={spark}
          pathLength="1"
          strokeDasharray="1"
          className="fill-none stroke-rose-800"
          strokeWidth="1.75"
          strokeLinejoin="round"
          style={{ ...play("hiw-spark"), strokeDashoffset: 0 }}
        />
        <circle
          r="3"
          className="fill-rose-800"
          style={{
            ...play("hiw-tip"),
            offsetPath: `path("${spark}")`,
            offsetDistance: "100%",
            offsetRotate: "0deg",
          }}
        />
        <text
          x={price.x + 12}
          y={price.y + CARD.h - 12}
          className={`fill-green-700 ${tiny}`}
          style={play("hiw-outcome")}
        >
          ▲ +0.30% higher
        </text>
      </g>
    </>
  );
}

export function PhaseBars({
  onPick,
  className,
}: {
  onPick: (phase: (typeof phases)[number]) => void;
  className?: string;
}) {
  return (
    <div className={`hiw-phases grid grid-cols-6 gap-1.5 ${className ?? ""}`}>
      {phases.map((phase, i) => (
        <button
          key={phase.name}
          type="button"
          onClick={() => onPick(phase)}
          className="group flex cursor-pointer flex-col gap-2 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
        >
          <span
            className="type-label text-[10px] tracking-[0.06em] text-rose-800 group-hover:underline"
            style={{ ...play(`hiw-tab-${i}`), opacity: i === phases.length - 1 ? 1 : 0.5 }}
          >
            {phase.name}
          </span>
          <span className="block h-[3px] overflow-hidden rounded-full bg-rose-200">
            <span
              className="block h-full origin-left bg-rose-800"
              style={{ ...play(`hiw-bar-${i}`), transform: "scaleX(1)" }}
            />
          </span>
        </button>
      ))}
    </div>
  );
}

export function Captions({ className }: { className?: string }) {
  return (
    <div className={`grid ${className ?? ""}`}>
      {phases.map((phase, i) => (
        <div
          key={phase.name}
          className="col-start-1 row-start-1 flex flex-col gap-2"
          style={{ ...play(`hiw-cap-${i}`), opacity: i === phases.length - 1 ? 1 : 0 }}
        >
          <h3 className="type-title-2 text-balance text-rose-800">{phase.title}</h3>
          <p className="type-body-lg text-pretty text-rose-700">{phase.line}</p>
        </div>
      ))}
    </div>
  );
}
