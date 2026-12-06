import {
  RiAlertLine,
  RiBankLine,
  RiBook2Line,
  RiBookOpenLine,
  RiCoinsLine,
  RiGlobalLine,
  RiGroupLine,
  RiHome5Line,
  RiListCheck2,
  RiLockLine,
  RiScales3Line,
  RiShieldLine,
  RiTimerLine,
} from "@repo/ui/icons";

export const nav = [
  {
    group: "Introduction",
    pages: [
      {
        slug: "overview",
        title: "Overview",
        blurb: "What Antera is and where to start",
        icon: RiHome5Line,
      },
      {
        slug: "antera-101",
        title: "Antera 101",
        blurb: "One round from start to finish",
        icon: RiBookOpenLine,
      },
    ],
  },
  {
    group: "Rounds",
    pages: [
      {
        slug: "the-round",
        title: "The round",
        blurb: "Six phases in about 24 minutes",
        icon: RiTimerLine,
      },
      {
        slug: "forecasts",
        title: "Forecasts",
        blurb: "Sealed first, revealed later",
        icon: RiLockLine,
      },
      {
        slug: "the-crowd",
        title: "The crowd",
        blurb: "Forecasts weighted by bond and track record",
        icon: RiGroupLine,
      },
      {
        slug: "the-judge",
        title: "The judge",
        blurb: "A correction capped at 15 points",
        icon: RiScales3Line,
      },
    ],
  },
  {
    group: "Money",
    pages: [
      {
        slug: "the-vault",
        title: "The vault",
        blurb: "The pool that trades on the final decision",
        icon: RiBankLine,
      },
      {
        slug: "bonds-and-payouts",
        title: "Bonds and payouts",
        blurb: "Paid by score against the round's average",
        icon: RiCoinsLine,
      },
      {
        slug: "profit-and-first-loss",
        title: "Profit and first loss",
        blurb: "Who gains, and who pays first",
        icon: RiShieldLine,
      },
    ],
  },
  {
    group: "Reference",
    pages: [
      {
        slug: "parameters",
        title: "Parameters",
        blurb: "Every number in one place",
        icon: RiListCheck2,
      },
      {
        slug: "network-and-records",
        title: "Network and records",
        blurb: "Hedera, HCS, Chainlink and SaucerSwap",
        icon: RiGlobalLine,
      },
      { slug: "glossary", title: "Glossary", blurb: "The words Antera uses", icon: RiBook2Line },
      { slug: "risks", title: "Risks", blurb: "Testnet, and not audited", icon: RiAlertLine },
    ],
  },
];

export const pages = nav.flatMap((group) =>
  group.pages.map((page) => ({ ...page, group: group.group })),
);
export type DocsPage = (typeof pages)[number];

export const hrefOf = (slug: string) => (slug === "overview" ? "/docs" : `/docs/${slug}`);

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
