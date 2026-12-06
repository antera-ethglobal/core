"use client";

import { cn } from "@repo/ui/cn";
import { RiCheckLine, RiExpandUpDownLine, RiFileCopyLine, RiLogoutBoxRLine } from "@repo/ui/icons";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@repo/ui/menu";
import { useState } from "react";
import { sidebarLabel } from "./sidebar-motion";

const account = { name: "mira.hbar", id: "0.0.4821193", balance: 12_480.5 };

const hbar = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function AccountMenu({ folded }: { folded: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Menu>
      <MenuTrigger
        aria-label={folded ? `Account ${account.name}` : undefined}
        className="flex w-full items-center gap-2.5 overflow-hidden rounded-xl p-1 text-left text-fg transition-colors outline-none hover:bg-rose-800/5 focus-visible:outline-2 focus-visible:outline-accent data-popup-open:bg-rose-800/5"
      >
        <span className="size-8 shrink-0 rounded-full bg-[conic-gradient(var(--color-rose-300),var(--color-rose-800),var(--color-amber-300),var(--color-rose-300))]" />
        <span className={cn("flex w-[150px] shrink-0 flex-col leading-tight", sidebarLabel)}>
          <span className="truncate type-body-sm font-medium">{account.name}</span>
          <span className="truncate type-caption font-mono text-fg-muted">{account.id}</span>
        </span>
        <RiExpandUpDownLine className={cn("mr-1.5 size-4 shrink-0 text-fg-muted", sidebarLabel)} />
      </MenuTrigger>
      <MenuContent
        side={folded ? "right" : "top"}
        align={folded ? "end" : "start"}
        className={folded ? "w-56" : "w-(--anchor-width)"}
      >
        <div className="flex flex-col gap-0.5 px-3 pt-2 pb-1.5">
          <span className="type-caption text-fg-muted">Balance</span>
          <span className="font-mono tabular-nums">{hbar.format(account.balance)} HBAR</span>
        </div>
        <MenuSeparator />
        <MenuItem
          closeOnClick={false}
          icon={copied ? <RiCheckLine className="text-success!" /> : <RiFileCopyLine />}
          onClick={() => {
            void navigator.clipboard.writeText(account.id);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
        >
          {copied ? "Copied" : "Copy account ID"}
        </MenuItem>
        <MenuItem icon={<RiLogoutBoxRLine />} disabled>
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
