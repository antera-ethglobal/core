import { Button } from "@repo/ui/button";
import { RiExternalLinkLine } from "@repo/ui/icons";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";

const rounds = { label: "Rounds", href: "/app/rounds" };

function Case({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-label text-fg-muted">{label}</h2>
      <div className="overflow-hidden rounded-t-2xl bg-surface pb-6 shadow-[0_1px_3px_rgb(79_1_25/0.06),0_0_0_1px_rgb(79_1_25/0.05)]">
        {children}
      </div>
    </section>
  );
}

export default function PageHeaderPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <Case label="Title">
        <PageHeader title="Overview" />
      </Case>
      <Case label="Title and buttons">
        <PageHeader title="Vault">
          <Button size="sm" variant="secondary">
            Withdraw
          </Button>
          <Button size="sm">Deposit</Button>
        </PageHeader>
      </Case>
      <Case label="Below a menu page">
        <PageHeader title="Round #1284" parent={rounds} />
      </Case>
      <Case label="Below a menu page, with a button">
        <PageHeader title="Round #1284" parent={rounds}>
          <Button size="sm" variant="secondary" endIcon={<RiExternalLinkLine />}>
            HCS record
          </Button>
        </PageHeader>
      </Case>
      <Case label="Long title">
        <PageHeader
          title="Round #1284: will HBAR be higher at 14:39 than at the 14:24 entry price of $0.28417?"
          parent={rounds}
        >
          <Button size="sm" variant="secondary" endIcon={<RiExternalLinkLine />}>
            HCS record
          </Button>
        </PageHeader>
      </Case>
    </div>
  );
}
