import { cn } from "@repo/ui/cn";


export const n = (x: number) => x.toLocaleString("en-US");
export const record = (x: number) => x.toFixed(2);
export const money = (x: number) => (x >= 0 ? "text-success" : "text-danger");

export function Sparkline({
  values,
  className,
  width = 56,
  height = 16,
}: {
  values: number[];
  className?: string;
  width?: number;
  height?: number;
}) {
  const mid = (Math.min(...values) + Math.max(...values)) / 2;
  const span = Math.max(0.08, Math.max(...values) - Math.min(...values));
  const lo = mid - span / 2;
  const hi = mid + span / 2;
  const pad = 2;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn("shrink-0 overflow-visible text-neutral-500", className)}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={x(last)} cy={y(values[last]!)} r="1.75" className="fill-neutral-800" />
    </svg>
  );
}

export function ByHand() {
  return (
    <span className="shrink-0 rounded-full px-1.5 type-caption font-sans tracking-normal whitespace-nowrap text-fg-muted inset-ring inset-ring-border">
      by hand
    </span>
  );
}
