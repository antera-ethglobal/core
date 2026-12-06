import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ReactNode } from "react";
import { cn } from "./cn";

export const Menu = BaseMenu.Root;
export const MenuTrigger = BaseMenu.Trigger;

type ContentProps = Omit<BaseMenu.Popup.Props, "className"> &
  Pick<BaseMenu.Positioner.Props, "side" | "align" | "sideOffset" | "alignOffset"> & {
    className?: string;
  };

export function MenuContent({
  className,
  side = "bottom",
  align = "start",
  sideOffset = 8,
  alignOffset,
  ...props
}: ContentProps) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        className="z-50 outline-none"
      >
        <BaseMenu.Popup
          className={cn(
            "flex min-w-48 origin-(--transform-origin) flex-col rounded-xl bg-surface p-1 text-fg shadow-[0_8px_24px_rgb(79_1_25/0.12),0_0_0_1px_rgb(79_1_25/0.08)] outline-none",
            "transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none forced-colors:border",
            className,
          )}
          {...props}
        />
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

type ItemProps = Omit<BaseMenu.Item.Props, "className"> & {
  className?: string;
  icon?: ReactNode;
};

export function MenuItem({ className, icon, children, ...props }: ItemProps) {
  return (
    <BaseMenu.Item
      className={cn(
        "flex h-8 cursor-default items-center gap-2.5 rounded-lg px-3 type-body-sm outline-none select-none data-disabled:opacity-50 data-highlighted:bg-fg/5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-muted",
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </BaseMenu.Item>
  );
}

export function MenuSeparator({ className }: { className?: string }) {
  return <BaseMenu.Separator className={cn("mx-1 my-1 h-px bg-border", className)} />;
}
