import { Accordion as BaseAccordion } from "@base-ui/react/accordion";
import { RiAddLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { cn } from "./cn";

const ease = "duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none";

type RootProps = Omit<BaseAccordion.Root.Props, "className"> & { className?: string };

export function Accordion({ className, ...props }: RootProps) {
  return <BaseAccordion.Root className={cn("flex flex-col", className)} {...props} />;
}

type ItemProps = Omit<BaseAccordion.Item.Props, "className" | "title"> & {
  className?: string;
  title: ReactNode;
  children: ReactNode;
};

export function AccordionItem({ className, title, children, ...props }: ItemProps) {
  return (
    <BaseAccordion.Item
      className={cn(
        "relative rounded-xl px-5 transition-colors data-open:bg-fg/5",
        "before:absolute before:inset-x-5 before:top-0 before:h-px before:bg-border before:transition-opacity first:before:hidden data-open:before:opacity-0 [[data-open]+&]:before:opacity-0",
        ease,
        "before:duration-300 before:motion-reduce:transition-none",
        className,
      )}
      {...props}
    >
      <BaseAccordion.Header>
        <BaseAccordion.Trigger className="flex w-full cursor-pointer items-center justify-between gap-6 rounded-lg py-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          {title}
          <RiAddLine
            aria-hidden
            className={cn(
              "size-5 shrink-0 text-accent transition-transform in-data-panel-open:rotate-45",
              ease,
            )}
          />
        </BaseAccordion.Trigger>
      </BaseAccordion.Header>
      <BaseAccordion.Panel
        className={cn(
          "h-(--accordion-panel-height) overflow-hidden transition-[height,opacity] data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0",
          ease,
        )}
      >
        <div className="pr-11 pb-6">{children}</div>
      </BaseAccordion.Panel>
    </BaseAccordion.Item>
  );
}
