import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

const pages = [
  { href: "/dev/button", label: "Button" },
  { href: "/dev/typography", label: "Typography" },
  { href: "/dev/colors", label: "Colors" },
  { href: "/dev/page-header", label: "Page header" },
  { href: "/dev/sheet", label: "Sheet" },
  { href: "/dev/dialog", label: "Dialog" },
];

export default function DevLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <div className="flex min-h-screen">
      <nav className="flex w-48 flex-col gap-1 border-r border-neutral-200 p-4 text-sm">
        {pages.map((page) => (
          <Link key={page.href} href={page.href} className="rounded px-2 py-1 hover:bg-neutral-100">
            {page.label}
          </Link>
        ))}
      </nav>
      <main className="flex flex-1 flex-col gap-4 p-8">{children}</main>
    </div>
  );
}
