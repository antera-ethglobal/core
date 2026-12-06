import * as ens from "./ens";
import * as rounds from "./rounds";
import * as rules from "./rules";

export type Round = {
  id: number;
  phase: number;
  consensus: number;
  target: number;
  traded: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  up: boolean;
  settleAfter: number;
  agents: string[];
  blend: { crowd: number; judge: number | null } | null;
  hcs: { decision?: number; outcome?: number };
  note: { text: string; model?: string } | null;
};

export type Agent = {
  address: string;
  name: string;
  ens: Named | null;
  reputation: number;
  bond: number;
  sealed: boolean;
  revealed: boolean;
  prob: number | null;
  reason: { text: string; model?: string; paid?: { href: string; amountHbar: number; seller: string } } | null;
};

export type Mine = {
  joined: boolean;
  reputation: number;
  sealed: boolean;
  revealed: boolean;
  commitHash: string | null;
  pending: number;
  shares: bigint;
  worth: number;
};

export type State = {
  roundId: number;
  hcsCount: number;
  phase: number;
  commitEnd: number;
  revealEnd: number;
  decideAt: number;
  settleAfter: number;
  running: boolean;
  principal: number;
  usdc: number;
  nav: number;
  price: number;
  priceAt: number;
  rules: { horizonSec: number; minBond: number; threshold: number; maxPosition: number; firstLoss: number; carry: number };
  rounds: Round[];
  agents: Agent[];
  mine: Mine | null;
};

export type Named = {
  name: string;
  label: string;
  address: string | null;
  description?: string;
  status?: string;
  verified: boolean;
  agentId?: string | number | null;
  kind?: string;
};

export type PricePoint = { t: number; price: number };

export const ROUNDS = rounds.ROUNDS as { address: `0x${string}`; contractId: string; topicId: string };
export const fetchState = rounds.fetchRoundsState as unknown as (account?: string) => Promise<State>;
export const fetchPrices = rounds.fetchPriceHistory as unknown as (count?: number) => Promise<PricePoint[]>;
export const encode = rounds.encode as unknown as (name: string, args?: unknown[]) => `0x${string}`;
export const commitmentOf = rounds.commitmentOf as unknown as (round: number, agent: string, bps: number, salt: string) => string;
export const secretMessage = rounds.secretMessage as (round: number) => string;
export const saltOf = rounds.saltOf as unknown as (signature: string) => string;
export const recoverProb = rounds.recoverProb as unknown as (round: number, agent: string, salt: string, hash: string) => number | null;
export const link = rounds.link as (kind: string, id: string) => string;
export const hcsRecord = rounds.hcsRecord as unknown as (sequence: number) => string;
export const scoreboard = rounds.scoreboard as unknown as (list: Round[]) => {
  rounds: number;
  crowd: number | null;
  final: number | null;
  judgedRounds: number;
  judgeOnJudged: number | null;
  crowdOnJudged: number | null;
  vaultVsHold: number;
};
export const fetchFleet = ens.fetchFleet as unknown as () => Promise<Named[]>;
export const isService = ens.isService as unknown as (entry: Named) => boolean;
export const explainChecks = ens.explainChecks as unknown as (agent: Named) => string;
export const ensParent = ens.ENS.parent as string;
export const payouts = rules.payouts as unknown as (
  entries: { address: string; bond: number; prob: number; rep: number }[],
  up: boolean,
  pnl: number,
) => { address: string; bond: number; paid: number }[];
