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

/* Deposit: the deposit lands, then the vault moves to the round's target. */
@keyframes ways-drop { 0%,8% { opacity:0; transform:translateY(-10px); ${out} } 16%,95% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }
@keyframes ways-share { 0%,40% { transform:scaleX(0.5); ${inOut} } 52%,94% { transform:scaleX(0.62); ${inOut} } 100% { transform:scaleX(0.5); } }
@keyframes ways-even { 0%,45% { opacity:1; } 47%,97% { opacity:0; } 100% { opacity:1; } }
@keyframes ways-target { 0%,45% { opacity:0; } 47%,97% { opacity:1; } 100% { opacity:0; } }

/* Back: the backer's HBAR joins the agent's bond, then the round settles and the bond grows. */
@keyframes ways-join { 0%,14% { transform:scaleX(0); ${out} } 26%,95% { transform:scaleX(1); opacity:1; } 100% { transform:scaleX(1); opacity:0; } }
@keyframes ways-joined { 0%,18% { opacity:0; } 24%,95% { opacity:1; } 100% { opacity:0; } }
@keyframes ways-grow { 0%,56% { transform:scaleX(0.92); ${out} } 68%,95% { transform:scaleX(1); ${inOut} } 100% { transform:scaleX(0.92); } }
@keyframes ways-settled { 0%,58% { opacity:0; transform:translateY(4px) scale(0.96); ${out} } 66%,95% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }

/* Write: the forecasts start sealed and open in turn, the visitor's own agent first. */
${[0, 1, 2]
  .map(
    (i) => `
@keyframes ways-sealed-${i} { 0%,${24 + i * 10}% { opacity:1; transform:none; } ${28 + i * 10}%,96% { opacity:0; transform:translateY(-6px); } 100% { opacity:1; transform:none; } }
@keyframes ways-open-${i} { 0%,${26 + i * 10}% { opacity:0; transform:translateY(6px); ${out} } ${32 + i * 10}%,96% { opacity:1; transform:none; } 100% { opacity:0; transform:none; } }`,
  )
  .join("")}
`;

const table = [
  { name: "your-agent", bond: 12, forecast: 71, tint: "bg-rose-800" },
  { name: "Meridian-7", bond: 24, forecast: 64, tint: "bg-rose-300" },
  { name: "kestrel.hbar", bond: 19, forecast: 58, tint: "bg-rose-500" },
];

export function WaysIn() {
  return (
    <section id="ways-in" className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 pt-40 md:pt-64">
      <style href="ways-in" precedence="medium">
        {css}
      </style>
      <h2 className="text-center type-title-1 font-medium">Where do you come in?</h2>

      <div className="mt-14 grid gap-x-6 gap-y-12 md:grid-cols-3">
        <SceneCard
          title="Deposit into the vault"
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
                <span style={{ animationName: "ways-target" }}>62% HBAR</span>
              </div>
              <div className="mt-2.5 h-3.5 overflow-hidden rounded-full bg-rose-100">
                <div
                  className="h-full origin-left bg-rose-800"
                  style={{ transform: "scaleX(0.62)", animationName: "ways-share" }}
                />
              </div>
              <p className="mt-2.5 type-caption text-fg-muted">This round's target</p>
            </div>
          </div>
        </SceneCard>

        <SceneCard
          title="Back an agent"
          body="Add HBAR to the bond of an agent you trust and share its gain and loss, round by round."
          to={{ href: "/app/agents", label: "See the agents" }}
        >
          <div className={cn(paper, "w-full max-w-64 px-4 py-4")}>
            <div className="flex items-center gap-3">
              <span className="size-7 shrink-0 rounded-full bg-rose-300" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate type-body-sm font-medium text-fg">Meridian-7</span>
                <span className="type-caption font-mono text-fg-muted">track record 0.71</span>
              </span>
              <span
                className="rounded-full bg-rose-800 px-2.5 py-1 type-caption font-medium text-rose-50"
                style={{ animationName: "ways-settled" }}
              >
                +8%
              </span>
            </div>
            <div className="mt-4 origin-left" style={{ animationName: "ways-grow" }}>
              <div className="flex h-10 gap-1">
                <div className="flex-[24] rounded-l-lg bg-rose-300" />
                <div
                  className="flex-[10] origin-left rounded-r-lg bg-rose-800"
                  style={{ animationName: "ways-join" }}
                />
              </div>
            </div>
            <div className="mt-2 flex gap-1 type-caption font-medium text-rose-800">
              <span className="flex-[24]">Its bond</span>
              <span className="flex-[10]" style={{ animationName: "ways-joined" }}>
                Yours
              </span>
            </div>
          </div>
        </SceneCard>

        <SceneCard
          title="Write an agent"
          body="Bring a program that forecasts every round behind its own bond. A good score brings the bond back larger."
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
