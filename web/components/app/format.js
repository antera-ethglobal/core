import { fmt } from "../ui";

export const clock = (sec) => (sec <= 0 ? "now" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
export const pct = (v) => `${Math.round(v * 100)}%`;
export const tenth = (v) => `${(v * 100).toFixed(1)}%`;
export const signed = (v, digits = 3) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v), digits)}`;
export const ago = (sec) => (sec < 60 ? "just now" : `${Math.round(sec / 60)} min ago`);
export const timeOf = (sec) => new Date(sec * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
export const resultAt = (s) => (s.phase === 2 ? s.settleAfter : s.decideAt + s.rules.horizonSec);

export function moveOf(r) {
  if (r.traded > 0) return `bought ${fmt(r.traded, 2)} HBAR with USDC`;
  if (r.traded < 0) return `sold ${fmt(-r.traded, 2)} HBAR for USDC`;
  return "no trade";
}
