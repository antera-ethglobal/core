import { RiArrowRightLine, RiSafe2Line, RiScales3Line, RiShieldCheckLine } from "@repo/ui/icons";
import Link from "next/link";

const limits = [
  {
    label: "First loss",
    Icon: RiShieldCheckLine,
    figure: "20%",
    from: 0,
    to: 20,
    body: "of a round's bonds pay for a vault loss before any deposit does.",
    docs: { href: "/docs/profit-and-first-loss", label: "How first loss works" },
  },
  {
    label: "Vault range",
    Icon: RiSafe2Line,
    figure: "25–75%",
    from: 25,
    to: 75,
    body: "The vault's HBAR share never leaves this range, and one trade is at most 20 HBAR.",
    docs: { href: "/docs/the-vault", label: "The vault's rules" },
  },
  {
    label: "Judge's reach",
    Icon: RiScales3Line,
    figure: "15 pts",
    from: 35,
    to: 65,
    body: "The most the judge can move the crowd. It is only sent numbers, so nobody can talk it round.",
    docs: { href: "/docs/the-judge", label: "About the judge" },
  },
];

export function Safety() {
  return (
    <section id="safety" className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 pt-40 md:pt-64">
      <h2 className="type-title-1 font-medium text-balance">Built to lose small</h2>
      <dl className="mt-14 grid gap-12 md:grid-cols-3 md:gap-0 md:divide-x md:divide-border">
        {limits.map(({ label, Icon, figure, from, to, body, docs }) => (
          <div key={label} className="flex flex-col md:px-10 md:first:pl-0 md:last:pr-0">
            <dt className="flex items-center gap-3 type-label text-rose-800">
              <span className="grid size-9 place-items-center rounded-full bg-rose-100">
                <Icon className="size-[18px]" />
              </span>
              {label}
            </dt>
            <dd className="mt-6 font-serif text-6xl leading-none tracking-tight text-rose-800 md:text-7xl">
              {figure}
            </dd>
            <dd className="relative mt-7 h-1.5 rounded-full bg-rose-100" aria-hidden>
              <span
                className="absolute inset-y-0 rounded-full bg-rose-800"
                style={{ left: `${from}%`, width: `${to - from}%` }}
              />
            </dd>
            <dd className="mt-5 mb-4 max-w-xs text-pretty text-fg-muted">{body}</dd>
            <dd className="mt-auto">
              <Link
                href={docs.href}
                className="inline-flex items-center gap-1.5 font-medium text-rose-800 underline-offset-4 hover:underline"
              >
                {docs.label}
                <RiArrowRightLine className="size-4" />
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
