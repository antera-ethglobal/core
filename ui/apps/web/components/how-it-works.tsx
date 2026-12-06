"use client";

import { grain } from "./grain";
import {
  Captions,
  film,
  keyframes,
  PhaseBars,
  phone,
  play,
  roundCss,
  RoundScene,
  useRound,
} from "./round-scene";

const shot = (x: number, y: number, zoom: number) =>
  `transform:translate(600px,270px) scale(${zoom}) translate(${-x}px,${-y}px);`;

const shots = {
  all: shot(800, 355, 0.75),
  agents: shot(405, 324, 1),
  crowd: shot(420, 324, 1.03),
  judge: shot(595, 288, 1.46),
  judgeIn: shot(595, 288, 1.5),
  vault: shot(1018, 326, 1.12),
  vaultIn: shot(1022, 326, 1.15),
  price: shot(1270, 362, 1.84),
  priceIn: shot(1270, 362, 1.94),
  back: shot(800, 355, 0.78),
};
const glide = "animation-timing-function:cubic-bezier(0.65,0,0.2,1);";
const creep = "animation-timing-function:cubic-bezier(0.3,0,0.7,1);";

const css = [
  roundCss,
  keyframes("hiw-camera", [
    [0, shots.all],
    [2.5, shots.all + glide],
    [10, shots.agents + creep],
    [26.5, shots.crowd + glide],
    [34, shots.judge + creep],
    [44.5, shots.judgeIn + glide],
    [52.5, shots.vault + creep],
    [60, shots.vaultIn + glide],
    [67.5, shots.price + creep],
    [78, shots.priceIn + glide],
    [87, shots.back + creep],
    [100, shots.all],
  ]),
].join("\n");

const alt =
  "One round: different agents seal their signals with collateral, the signals open into the crowd, the judge nudges it, one decision moves the vault, the price settles the round and track records change.";

export function HowItWorks() {
  const { ref, jump } = useRound<HTMLDivElement>();
  return (
    <section id="how-it-works" className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 pt-20 md:pt-28">
      <style href="how-it-works" precedence="medium">
        {css}
      </style>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center">
        <p className="type-label text-rose-800">How it works</p>
        <h2 className="type-title-1 text-balance">Many signals in, one action out</h2>
        <p className="max-w-xl type-body-lg text-pretty text-fg-muted">
          About every 24 minutes: will HBAR be higher in 15 minutes? Follow one round from sealed
          signals to a trade and back. The numbers are an example.
        </p>
      </div>
      <div
        ref={ref}
        className="hiw-scene mt-14 overflow-hidden rounded-3xl bg-rose-50"
        style={{ backgroundImage: grain }}
      >
        <svg
          viewBox="0 0 1200 600"
          className="hidden w-full mask-b-from-86% md:block"
          role="img"
          aria-label={alt}
        >
          <g
            className="hiw-camera"
            style={{
              ...play("hiw-camera"),
              transform: "translate(600px,270px) scale(0.75) translate(-800px,-355px)",
            }}
          >
            <RoundScene geo={film} wobble={false} />
          </g>
        </svg>
        <svg
          viewBox={`0 0 ${phone.w} ${phone.h}`}
          className="w-full px-5 pt-8 md:hidden"
          role="img"
          aria-label={alt}
        >
          <RoundScene geo={phone} />
        </svg>
        <div className="relative grid gap-8 px-5 pt-8 pb-8 md:-mt-6 md:grid-cols-[1fr_22rem] md:items-end md:gap-12 md:px-10 md:pt-0 md:pb-10">
          <Captions className="min-h-32 md:min-h-0" />
          <PhaseBars onPick={jump} className="md:pb-1.5" />
        </div>
      </div>
    </section>
  );
}
