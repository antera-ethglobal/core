import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { RiCloseLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";

export const Sheet = BaseDialog.Root;
export const SheetTrigger = BaseDialog.Trigger;
export const SheetClose = BaseDialog.Close;

const motion = {
  backdrop:
    "motion-safe:transition-opacity motion-safe:duration-280 motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)] motion-safe:data-ending-style:duration-220 motion-reduce:transition-opacity motion-reduce:duration-150 motion-reduce:ease-out",
  popup:
    "motion-safe:transition-transform motion-safe:duration-280 motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)] motion-safe:data-ending-style:translate-x-[calc(100%+1rem)] motion-safe:data-ending-style:duration-220 motion-safe:data-starting-style:translate-x-[calc(100%+1rem)] motion-reduce:transition-opacity motion-reduce:duration-150 motion-reduce:ease-out motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:opacity-0",
};

type ContentProps = Omit<BaseDialog.Popup.Props, "className"> & {
  className?: string;
  footer?: ReactNode;
};

export function SheetContent({ className, footer, children, ...props }: ContentProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop
        className={cn(
          "fixed inset-0 z-50 bg-neutral-800/18 data-ending-style:opacity-0 data-starting-style:opacity-0",
          motion.backdrop,
        )}
      />
      <BaseDialog.Popup
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col overflow-hidden overscroll-contain bg-surface text-fg shadow-2xl outline-none sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[27rem] sm:rounded-2xl sm:inset-ring sm:inset-ring-border forced-colors:border",
          motion.popup,
          className,
        )}
        {...props}
      >
        {children}
        {footer && <div className="border-t border-border bg-surface px-5 pt-4 pb-5">{footer}</div>}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

export function SheetHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-4 pb-4", className)}>
      <div className="flex min-w-0 flex-col gap-1 pt-1">{children}</div>
      <SheetClose
        render={
          <Button variant="ghost" size="sm" iconOnly aria-label="Close">
            <RiCloseLine />
          </Button>
        }
      />
    </div>
  );
}

type TitleProps = Omit<BaseDialog.Title.Props, "className"> & { className?: string };

export function SheetTitle({ className, ...props }: TitleProps) {
  return <BaseDialog.Title className={cn("type-title-3", className)} {...props} />;
}

export function SheetBody({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-6", className)}
    >
      {children}
    </div>
  );
}
