"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import { cn } from "@japra/ui";
import { FileText, Receipt, RefreshCw, ShoppingBag, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";

interface PosNavLinksProps {
  pathname: string;
  cartCount: number;
  heldBillsCount: number;
  shiftOrdersCount: number;
  pendingOrdersCount: number;
  onNavigate: () => void;
}

interface NavItemConfig {
  href: string;
  label: string;
  shortcut?: string;
  icon: LucideIcon;
  count: number | null;
  warnCount?: boolean;
}

export function PosNavLinks({
  pathname,
  cartCount,
  heldBillsCount,
  shiftOrdersCount,
  pendingOrdersCount,
  onNavigate,
}: PosNavLinksProps) {
  const m = usePosMessages();

  const navItems: NavItemConfig[] = [
    {
      href: "/pos/register",
      label: m.pos.nav.register.replace(/\s*\(F2\)$/, ""),
      shortcut: "F2",
      icon: ShoppingBag,
      count: cartCount > 0 ? cartCount : null,
    },
    {
      href: "/pos/held-bills",
      label: m.pos.nav.heldBills,
      icon: FileText,
      count: heldBillsCount > 0 ? heldBillsCount : null,
    },
    {
      href: "/pos/orders",
      label: m.pos.nav.orders,
      icon: Receipt,
      count: shiftOrdersCount > 0 ? shiftOrdersCount : null,
    },
    {
      href: "/pos/shift",
      label: m.pos.nav.shift,
      icon: Store,
      count: null,
    },
    {
      href: "/pos/sync-queue",
      label: m.pos.nav.syncQueue,
      icon: RefreshCw,
      count: pendingOrdersCount > 0 ? pendingOrdersCount : null,
      warnCount: pendingOrdersCount > 0,
    },
  ];

  return (
    <nav aria-label="Rute Operasional Kasir" className="mt-4 space-y-1">
      <p className="px-2 pb-1 font-mono text-xs font-semibold uppercase tracking-wider text-muted">
        Operasional Kasir
      </p>
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-between gap-2.5 rounded-xl px-3 text-[13px] font-medium transition-colors",
              active
                ? "bg-[var(--sidebar-active-bg)] font-semibold text-ink ring-1 ring-accent-border"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={cn("size-4 shrink-0", active ? "text-accent" : "text-muted")}
                aria-hidden
              />
              <span className="truncate">{item.label}</span>
            </span>

            <span className="flex shrink-0 items-center gap-1.5">
              {item.count !== null ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                    item.warnCount
                      ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                      : "bg-surface-2 text-ink",
                  )}
                >
                  {item.count}
                </span>
              ) : null}
              {item.shortcut ? (
                <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-xs text-muted">
                  {item.shortcut}
                </kbd>
              ) : null}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
