"use client";

import { cn } from "@repo/ui/cn";
import {
  RiBankFill,
  RiBankLine,
  RiBookOpenLine,
  RiBriefcase4Fill,
  RiBriefcase4Line,
  RiCloseLine,
  RiDashboardFill,
  RiDashboardLine,
  RiRobot2Fill,
  RiRobot2Line,
  RiSideBarLine,
  RiTimerFill,
  RiTimerLine,
} from "@repo/ui/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "./account-menu";
import { AgentCard } from "./agent-card";
import { LogoMark, wordmarkPath, wordmarkViewBox } from "./logo";
import { sidebarBlock, sidebarLabel } from "./sidebar-motion";

const pages = [
  { href: "/app", label: "Overview", icon: RiDashboardLine, activeIcon: RiDashboardFill },
  { href: "/app/vault", label: "Vault", icon: RiBankLine, activeIcon: RiBankFill },
  { href: "/app/rounds", label: "Rounds", icon: RiTimerLine, activeIcon: RiTimerFill },
  {
    href: "/app/portfolio",
    label: "Portfolio",
    icon: RiBriefcase4Line,
    activeIcon: RiBriefcase4Fill,
  },
  { href: "/app/agents", label: "Agents", icon: RiRobot2Line, activeIcon: RiRobot2Fill },
];

const navItem =
  "flex h-9 items-center gap-3 overflow-hidden rounded-full px-[11px] text-left text-rose-800/70 transition-[color,background-color,box-shadow] duration-150 outline-none hover:bg-rose-800/5 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-accent";
const activeItem =
  "bg-surface text-rose-800 shadow-[0_1px_2px_rgb(79_1_25/0.08),0_0_0_1px_rgb(79_1_25/0.06)] hover:bg-surface";

type Props = {
  folded: boolean;
  onToggle: () => void;
  toggleLabel: string;
  onNavigate?: () => void;
  cardHidden: boolean;
  onHideCard: () => void;
};

export function AppSidebar({
  folded,
  onToggle,
  toggleLabel,
  onNavigate,
  cardHidden,
  onHideCard,
}: Props) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col px-3 pt-4 pb-3 text-rose-800">
      <div className="relative flex h-10 items-center">
        {folded ? (
          <button
            type="button"
            aria-label={toggleLabel}
            onClick={onToggle}
            className="group/mark grid size-10 shrink-0 place-items-center rounded-full outline-none hover:bg-rose-800/5 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <LogoMark className="col-start-1 row-start-1 h-7 w-auto group-hover/mark:opacity-0 group-focus-visible/mark:opacity-0" />
            <RiSideBarLine className="col-start-1 row-start-1 size-[18px] opacity-0 group-hover/mark:opacity-100 group-focus-visible/mark:opacity-100" />
          </button>
        ) : (
          <Link
            href="/"
            aria-label="Antera home"
            onClick={onNavigate}
            className="grid size-10 shrink-0 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-accent"
          >
            <LogoMark className="h-7 w-auto" />
          </Link>
        )}
        <svg
          viewBox={wordmarkViewBox}
          fill="currentColor"
          aria-hidden
          className={cn("mt-1 h-[19px] w-auto shrink-0", sidebarLabel)}
        >
          <path d={wordmarkPath} />
        </svg>
        <button
          type="button"
          aria-label={toggleLabel}
          aria-hidden={folded || undefined}
          tabIndex={folded ? -1 : undefined}
          onClick={onToggle}
          className={cn(
            "absolute right-0 grid size-8 place-items-center rounded-full text-rose-800/60 outline-none group-data-folded/side:pointer-events-none hover:bg-rose-800/5 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-accent",
            sidebarLabel,
          )}
        >
          {toggleLabel === "Close menu" ? (
            <RiCloseLine className="size-[18px]" />
          ) : (
            <RiSideBarLine className="size-[18px]" />
          )}
        </button>
      </div>
      <nav aria-label="App" className="mt-7 flex flex-col gap-1">
        {pages.map((page) => {
          const active =
            page.href === "/app" ? pathname === "/app" : pathname.startsWith(page.href);
          const Icon = active ? page.activeIcon : page.icon;
          return (
            <Link
              key={page.href}
              href={page.href}
              aria-current={active ? "page" : undefined}
              aria-label={folded ? page.label : undefined}
              title={folded ? page.label : undefined}
              onClick={onNavigate}
              className={cn(navItem, active && activeItem)}
            >
              <Icon className="size-[18px] shrink-0" />
              <span className={sidebarLabel}>{page.label}</span>
            </Link>
          );
        })}
      </nav>
      <div
        className={cn(
          "mt-6 flex origin-top-left flex-col gap-0.5 border-t border-rose-800/10 pt-6",
          sidebarBlock,
        )}
      >
        <Link href="/docs" onClick={onNavigate} className={navItem}>
          <RiBookOpenLine className="size-[18px] shrink-0" />
          <span className={sidebarLabel}>Docs</span>
        </Link>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        {!cardHidden && (
          <div className={cn("w-[232px] origin-bottom-left", sidebarBlock)}>
            <AgentCard onHidden={onHideCard} />
          </div>
        )}
        <AccountMenu folded={folded} />
      </div>
    </div>
  );
}
