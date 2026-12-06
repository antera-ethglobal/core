import { Button as BaseButton } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "./cn";

const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full whitespace-nowrap transition-[color,background-color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-busy:cursor-wait data-disabled:not-aria-busy:cursor-not-allowed data-disabled:not-aria-busy:opacity-50 motion-safe:not-data-disabled:active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-(--fill) text-(--on-fill) [--fill:var(--color-fg)] [--on-fill:var(--color-surface)] hover:bg-(--fill)/85",
        secondary:
          "bg-surface text-fg inset-ring inset-ring-border-strong hover:bg-fg/5 forced-colors:border",
        ghost: "text-fg hover:bg-fg/5",
        danger: "bg-danger text-white hover:bg-danger/90",
      },
      size: {
        sm: "h-8 px-3.5 type-body-sm",
        md: "h-9 px-4 type-body",
      },
      iconOnly: {
        true: "aspect-square px-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

const iconPadding = {
  sm: { start: "pl-2.5", end: "pr-2.5" },
  md: { start: "pl-3", end: "pr-3" },
};

type ButtonProps = Omit<BaseButton.Props, "className" | "style"> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    style?: CSSProperties;
    loading?: boolean;
    fill?: string;
    startIcon?: ReactNode;
    endIcon?: ReactNode;
  };

export function Button({
  className,
  variant,
  size,
  iconOnly,
  loading = false,
  disabled,
  fill,
  style,
  startIcon,
  endIcon,
  children,
  ...props
}: ButtonProps) {
  const padding = iconPadding[size ?? "md"];
  const content = (
    <>
      {startIcon}
      {children}
      {endIcon}
    </>
  );
  return (
    <BaseButton
      className={cn(
        buttonVariants({ variant, size, iconOnly }),
        startIcon && padding.start,
        endIcon && padding.end,
        className,
      )}
      disabled={disabled || loading}
      focusableWhenDisabled={loading}
      aria-busy={loading || undefined}
      style={fill ? { ...fillVars(fill), ...style } : style}
      {...props}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center gap-1.5">{content}</span>
          <Spinner className="absolute" />
        </>
      ) : (
        content
      )}
    </BaseButton>
  );
}

function fillVars(fill: string) {
  return {
    "--fill": fill,
    "--on-fill": `oklch(from ${fill} clamp(0, (0.6 - l) * 1000, 1) 0 0)`,
  } as CSSProperties;
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden className={cn("animate-spin", className)}>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      <path
        d="M14.5 8A6.5 6.5 0 0 0 8 1.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
