export { signed, signedPct } from "@/components/rounds/lib";

export const n = (x: number) => x.toLocaleString("en-US");
export const fmt = (x: number, digits = 1) =>
  x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (x: number, digits = 1) => `${fmt(x * 100, digits)}%`;
export const dollars = (x: number) => `$${fmt(x, 2)}`;
export const tone = (x: number) => (x >= 0 ? "text-success" : "text-danger");
