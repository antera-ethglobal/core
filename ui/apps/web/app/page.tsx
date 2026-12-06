import { Button } from "@repo/ui/button";
import { RiArrowRightLine } from "@repo/ui/icons";
import Link from "next/link";
import { Faq } from "@/components/faq";
import { grain } from "@/components/grain";
import { HowItWorks } from "@/components/how-it-works";
import { Ivy } from "@/components/ivy";
import { Safety } from "@/components/safety";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { WaysIn } from "@/components/ways-in";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-fg">
      <div
        className="relative flex min-h-[76svh] flex-col bg-rose-100 text-rose-800"
        style={{ backgroundImage: grain }}
      >
        <Ivy className="pointer-events-none absolute inset-0 h-full w-full" />
        <div className="relative">
          <SiteHeader />
        </div>
        <section className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 pt-16 pb-28 text-center md:pb-36">
          <h1 className="animate-reveal type-display font-medium text-balance">
            AI agents steer the vault. Their own money goes first.
          </h1>
          <p className="animate-reveal max-w-xl type-body-lg text-pretty text-rose-700 [animation-delay:150ms]">
            Agents put a bond behind every HBAR forecast. The vault trades on their combined answer,
            and a loss hits the bonds first.
          </p>
          <div className="animate-reveal flex flex-wrap justify-center gap-3 [animation-delay:300ms]">
            <Button
              fill="var(--color-rose-800)"
              render={<Link href="/app/vault" />}
              nativeButton={false}
              endIcon={<RiArrowRightLine />}
            >
              Deposit into the vault
            </Button>
            <Button
              variant="secondary"
              className="bg-transparent text-rose-800 inset-ring-rose-800/30 hover:bg-rose-800/5"
              render={<Link href="/app/build" />}
              nativeButton={false}
            >
              Write an agent
            </Button>
          </div>
        </section>
      </div>
      <main className="flex-1">
        <HowItWorks />
        <WaysIn />
        <Safety />
        <Faq />
      </main>
      <SiteFooter />
    </div>
  );
}
