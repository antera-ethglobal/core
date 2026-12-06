import { Button } from "@repo/ui/button";
import { RiAddLine, RiArrowRightLine } from "@repo/ui/icons";
import type { ReactNode } from "react";

const variants = ["primary", "secondary", "ghost", "danger"] as const;
const sizes = ["md", "sm"] as const;
const fills = ["var(--color-accent)", "var(--color-rose-300)", "#2563eb"];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 type-caption text-fg-muted">{label}</span>
      {children}
    </div>
  );
}

export default function ButtonPage() {
  return (
    <div className="flex flex-col gap-8">
      {sizes.map((size) => (
        <section key={size} className="flex flex-col gap-3">
          <h2 className="type-label text-fg-muted">Size {size}</h2>
          {variants.map((variant) => (
            <Row key={variant} label={variant}>
              <Button variant={variant} size={size}>
                Deposit
              </Button>
              <Button variant={variant} size={size} startIcon={<RiAddLine />}>
                Back agent
              </Button>
              <Button variant={variant} size={size} endIcon={<RiArrowRightLine />}>
                Continue
              </Button>
              <Button variant={variant} size={size} iconOnly aria-label="Add">
                <RiAddLine />
              </Button>
              <Button variant={variant} size={size} startIcon={<RiAddLine />} loading>
                Back agent
              </Button>
              <Button variant={variant} size={size} disabled>
                Disabled
              </Button>
            </Row>
          ))}
        </section>
      ))}
      <section className="flex flex-col gap-3">
        <h2 className="type-label text-fg-muted">Primary with fill</h2>
        {fills.map((fill) => (
          <Row key={fill} label={fill}>
            <Button fill={fill}>Deposit</Button>
            <Button fill={fill} startIcon={<RiAddLine />}>
              Back agent
            </Button>
            <Button fill={fill} iconOnly aria-label="Add">
              <RiAddLine />
            </Button>
            <Button fill={fill} startIcon={<RiAddLine />} loading>
              Back agent
            </Button>
            <Button fill={fill} disabled>
              Disabled
            </Button>
          </Row>
        ))}
      </section>
    </div>
  );
}
