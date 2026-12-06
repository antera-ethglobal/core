import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { RiCloseLine } from "@remixicon/react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";

export const Dialog = BaseDialog.Root;
export const DialogTrigger = BaseDialog.Trigger;
export const DialogClose = BaseDialog.Close;

const motion = {
  backdrop: "transition-opacity duration-150 ease-out",
  popup:
    "transition-[opacity,translate,scale] duration-220 ease-[cubic-bezier(0.23,1,0.32,1)] data-ending-style:duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:data-ending-style:translate-y-2 motion-safe:data-ending-style:scale-98 motion-safe:data-starting-style:translate-y-2 motion-safe:data-starting-style:scale-98",
};

type ContentProps = Omit<BaseDialog.Popup.Props, "className"> & {
  className?: string;
  footer?: ReactNode;
};

export function DialogContent({ className, footer, children, ...props }: ContentProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop
        className={cn(
          "fixed inset-0 z-50 bg-black/30 data-ending-style:opacity-0 data-starting-style:opacity-0",
          motion.backdrop,
        )}
      />
      <BaseDialog.Popup
        className={cn(
          "fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden overscroll-contain rounded-2xl bg-surface pb-6 text-fg shadow-xl outline-none forced-colors:border",
          motion.popup,
          className,
        )}
        {...props}
      >
        {children}
        {footer && <div className="px-6 pt-5">{footer}</div>}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

export function DialogHeader({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 pt-5 pr-4 pl-6", className)}>
      <div className="flex min-w-0 flex-col gap-1">{children}</div>
      <DialogClose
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

export function DialogTitle({ className, ...props }: TitleProps) {
  return <BaseDialog.Title className={cn("type-heading-md", className)} {...props} />;
}

export function DialogBody({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-5", className)}>
      {children}
    </div>
  );
}
