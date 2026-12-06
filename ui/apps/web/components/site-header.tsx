import { Button } from "@repo/ui/button";
import Link from "next/link";
import { Logo } from "./logo";

const links = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#leverage", label: "Leverage" },
  { href: "#ways-in", label: "Plug in" },
  { href: "#safety", label: "Safety" },
  { href: "/docs", label: "Docs" },
];

export function SiteHeader() {
  return (
    <header className="mx-auto grid h-18 w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-6">
      <Link href="/" aria-label="Antera home" className="justify-self-start">
        <Logo className="h-9 w-auto" />
      </Link>
      <nav className="hidden items-center gap-1 md:flex">
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="rounded-full px-3 py-1.5 opacity-75 transition-[opacity,background-color] duration-150 ease-out hover:bg-current/5 hover:opacity-100 hover:duration-0"
          >
            {link.label}
          </a>
        ))}
      </nav>
      <Button
        className="col-start-3 justify-self-end"
        fill="var(--color-rose-800)"
        render={<Link href="/app" />}
        nativeButton={false}
      >
        Launch app
      </Button>
    </header>
  );
}
