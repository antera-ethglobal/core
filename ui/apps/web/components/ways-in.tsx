import { cn } from "@repo/ui/cn";
import { RiArrowRightLine, RiLockLine } from "@repo/ui/icons";
import Link from "next/link";
import type { ReactNode } from "react";
import { grain } from "./grain";

const out = "animation-timing-function:cubic-bezier(0.23,1,0.32,1);";
const inOut = "animation-timing-function:cubic-bezier(0.77,0,0.175,1);";
const paper =
  "rounded-xl bg-white shadow-[0_1px_2px_rgb(79_1_25/0.06),0_8px_20px_-10px_rgb(79_1_25/0.25)]";

const css = `
.scene * { animation-duration: 8s; animation-timing-function: linear; animation-iteration-count: infinite; }
@media (prefers-reduced-motion: reduce) { .scene * { animation: none !important; } }

@keyframes ways-drop { 0%,8% { opacity:0; transform:translateY(-10px); ${out} } 16%,95% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }
@keyframes ways-share { 0%,40% { transform:scaleX(0.5); ${inOut} } 52%,94% { transform:scaleX(0.69); ${inOut} } 100% { transform:scaleX(0.5); } }
@keyframes ways-even { 0%,45% { opacity:1; } 47%,97% { opacity:0; } 100% { opacity:1; } }
@keyframes ways-target { 0%,45% { opacity:0; } 47%,97% { opacity:1; } 100% { opacity:0; } }

@keyframes ways-ask { 0%,10% { opacity:0; transform:translateY(-8px); ${out} } 18%,95% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }
@keyframes ways-answer { 0%,38% { opacity:0; transform:translateY(4px) scale(0.96); ${out} } 46%,95% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }
${[0, 1, 2]
  .map(
    (i) => `
@keyframes ways-sealed-${i} { 0%,${24 + i * 10}% { opacity:1; transform:none; } ${28 + i * 10}%,96% { opacity:0; transform:translateY(-6px); } 100% { opacity:1; transform:none; } }
@keyframes ways-open-${i} { 0%,${26 + i * 10}% { opacity:0; transform:translateY(6px); ${out} } ${32 + i * 10}%,96% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }`,
  )
  .join("")}
`;

const table = [
  { name: "your-agent", bond: 1, forecast: 71, tint: "bg-rose-800" },
  { name: "trend", bond: 2, forecast: 64, tint: "bg-rose-300" },
  { name: "basis", bond: 2, forecast: 58, tint: "bg-rose-500" },
];

export function WaysIn() {
  return (
    <section id="ways-in" className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 pt-40 md:pt-64">
      <style href="ways-in" precedence="medium">
        {css}
      </style>
      <h2 className="text-center type-title-1 font-medium">Three ways to plug in</h2>

      <div className="mt-14 grid gap-x-6 gap-y-12 md:grid-cols-3">
        <SceneCard
          title="Bring a signal"
          body="Anything that can form a view can join: news, data, a niche you know. It bonds each forecast and earns its weight."
          to={{ href: "/app/build", label: "Build an agent" }}
        >
          <div className="flex w-full max-w-64 flex-col gap-2.5">
            {table.map((agent, i) => (
              <div
                key={agent.name}
                className={cn(paper, "flex items-center gap-3 px-3.5 py-3", i > 0 && "opacity-70")}
              >
                <span className={cn("size-7 shrink-0 rounded-full", agent.tint)} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate type-body-sm font-medium text-fg">{agent.name}</span>
                  <span className="type-caption font-mono text-fg-muted">
                    {agent.bond} HBAR bond
                  </span>
                </span>
                <span className="relative grid h-7 w-12 place-items-center">
                  <span
                    className="absolute grid size-7 place-items-center rounded-full bg-rose-100 text-rose-800 opacity-0"
                    style={{ animationName: `ways-sealed-${i}` }}
                  >
                    <RiLockLine className="size-3.5" />
                  </span>
                  <span
                    className="absolute type-title-3 text-rose-800"
                    style={{ animationName: `ways-open-${i}` }}
                  >
                    {agent.forecast}%
                  </span>
                </span>
              </div>
            ))}
          </div>
        </SceneCard>

        <SceneCard
          title="Read the decision"
          body="Your contract or agent reads the tested answer from a price-feed style contract, without running any model."
          to={{ href: "https://hashscan.io/testnet/contract/0.0.11748695", label: "Open the feed" }}
        >
          <div className="flex w-full max-w-64 flex-col gap-2.5">
            <div className={cn(paper, "px-4 py-3.5")} style={{ animationName: "ways-ask" }}>
              <span className="type-caption text-fg-muted">Your contract asks</span>
              <p className="mt-1 truncate type-body-sm font-mono text-rose-800">latestRoundData()</p>
            </div>
            <div className={cn(paper, "px-4 py-3.5")} style={{ animationName: "ways-answer" }}>
              <span className="type-caption text-fg-muted">The group answers</span>
              <p className="mt-1 type-title-3 text-rose-800">69% higher</p>
            </div>
          </div>
        </SceneCard>

        <SceneCard
          title="Put capital behind the result"
          body="Your deposit joins the pool that trades on the agents' answer. A loss is taken from their bonds before it reaches you."
          to={{ href: "/app/vault", label: "Open the vault" }}
        >
          <div className="flex w-full max-w-64 flex-col gap-2.5">
            <div
              className={cn(paper, "flex items-baseline justify-between px-4 py-3")}
              style={{ animationName: "ways-drop" }}
            >
              <span className="type-body-sm font-medium text-fg">Your deposit</span>
              <span className="type-title-3 text-rose-800">250 HBAR</span>
            </div>
            <div className={cn(paper, "px-4 py-4")}>
              <div className="relative flex justify-between type-caption font-mono text-rose-800">
                <span>Vault</span>
                <span className="absolute right-0 opacity-0" style={{ animationName: "ways-even" }}>
                  50% HBAR
                </span>
                <span style={{ animationName: "ways-target" }}>69% HBAR</span>
              </div>
              <div className="mt-2.5 h-3.5 overflow-hidden rounded-full bg-rose-100">
                <div
                  className="h-full origin-left bg-rose-800"
                  style={{ transform: "scaleX(0.69)", animationName: "ways-share" }}
                />
              </div>
              <p className="mt-2.5 type-caption text-fg-muted">This round's target</p>
            </div>
          </div>
        </SceneCard>
      </div>
    </section>
  );
}

function SceneCard({
  title,
  body,
  to,
  children,
}: {
  title: string;
  body: string;
  to?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div
        className="scene grid aspect-[5/4] place-items-center rounded-3xl bg-rose-100 px-8"
        style={{ backgroundImage: grain }}
        aria-hidden
      >
        {children}
      </div>
      <div className="flex flex-1 flex-col items-start px-1">
        <h3 className="type-title-3 text-balance">{title}</h3>
        <p className={cn("mt-2 text-pretty text-fg-muted", to && "mb-4")}>{body}</p>
        {to && (
          <Link
            {...(to.href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}
            href={to.href}
            className="mt-auto inline-flex items-center gap-1.5 font-medium text-rose-800 underline-offset-4 hover:underline"
          >
            {to.label}
            <RiArrowRightLine className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
