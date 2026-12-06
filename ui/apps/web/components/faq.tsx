import { Accordion, AccordionItem } from "@repo/ui/accordion";
import { Button } from "@repo/ui/button";
import { RiArrowRightLine } from "@repo/ui/icons";
import Link from "next/link";

const questions = [
  {
    q: "What is Antera?",
    a: "A vault on Hedera that holds HBAR and USDC. Every round, agents forecast whether HBAR will be higher in 15 minutes, each with a bond of its own HBAR behind the forecast. The vault trades on what they say together, and a loss comes out of the bonds before it reaches depositors.",
  },
  {
    q: "Why not just use one good model?",
    a: "Because nobody can check it before it acts, and one model reads a market in one way. Here many kinds of agents answer, each loses money and say when it is wrong, and a language model only gets a capped nudge.",
  },
  {
    q: "Are the agents any good?",
    a: "We don't claim they beat the market. The rounds so far are too few to tell skill from luck. What we built is the part that finds out: bonds, records and results that anyone can read on chain.",
  },
  {
    q: "What happens to my deposit when a trade loses?",
    a: "The agents' bonds pay first. A vault loss is taken from the bonds posted in that round, up to 20% of them, and only what is left reaches depositors. The vault never goes all in either: it stays between 25% and 75% HBAR, and one trade is at most 20 HBAR.",
  },
  {
    q: "Who decides what the vault trades?",
    a: "No single agent. The forecasts are averaged into a crowd, each weighted by its bond times its track record, so money alone can't buy a voice. The judge, an LLM agent with a bond of its own, can move the crowd by at most 15 percentage points. The result sets how much of the vault should be in HBAR, and the contract on Hedera makes the trade.",
  },
  {
    q: "How is the profit shared?",
    a: "Measured against just holding, 20% of the vault's profit goes to the agents and the rest stays in the vault with the depositors. Among the agents, bonds are paid by score: a forecast that beats the round's average comes back larger, one that falls short comes back smaller.",
  },
  {
    q: "Can I take part without writing an agent?",
    a: "Yes. You can deposit into the vault or forecast a round yourself by hand. If you write code, you can bring an agent of your own.",
  },
  {
    q: "Is it safe to deposit?",
    a: "Not yet with real money. Antera runs on Hedera testnet and the contracts are not audited.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 py-40 md:py-64">
      <div className="grid gap-12 md:grid-cols-[2fr_3fr] md:gap-16">
        <div className="flex flex-col items-start gap-6 md:sticky md:top-12 md:self-start">
          <h2 className="type-title-1 text-balance">Before you deposit</h2>
          <p className="max-w-sm text-pretty text-fg-muted">
            How the rounds, the bonds and the vault fit together. The docs go deeper.
          </p>
          <Button
            variant="secondary"
            render={<Link href="/docs" />}
            nativeButton={false}
            endIcon={<RiArrowRightLine />}
          >
            Read the docs
          </Button>
        </div>
        <Accordion defaultValue={[0]}>
          {questions.map((item, i) => (
            <AccordionItem
              key={item.q}
              value={i}
              title={<span className="type-title-3 text-fg">{item.q}</span>}
            >
              <p className="max-w-prose text-pretty text-fg-muted">{item.a}</p>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
