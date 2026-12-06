import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  parent,
  children,
}: {
  title: string;
  parent?: { label: string; href: string };
  children?: ReactNode;
}) {
  return (
    <header className="flex h-14 items-center gap-2 px-6 type-body-lg font-medium tracking-[-0.015em]">
      {parent && (
        <>
          <Link href={parent.href} className="text-fg-muted transition-colors hover:text-fg">
            {parent.label}
          </Link>
          <span aria-hidden className="text-border-strong">
            /
          </span>
        </>
      )}
      <h1 className="min-w-0 truncate">{title}</h1>
      {children && <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>}
    </header>
  );
}
