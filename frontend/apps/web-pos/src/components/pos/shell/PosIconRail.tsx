"use client";

import { PosThemeToggle } from "@/components/pos/theme/PosThemeToggle";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { cn } from "@japra/ui";
import { FileText, Lock, Receipt, RefreshCw, ShoppingBag, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";

interface RailItem {
  href: string;
  label: string;
  icon: LucideIcon;
  count: number | null;
  warn?: boolean;
}

interface PosIconRailProps {
  pathname: string;
  pos: PosSessionContextValue;
}

export function PosIconRail({ pathname, pos }: PosIconRailProps) {
  const m = usePosMessages();
  const cartQty = pos.cartLines.reduce((sum, l) => sum + l.qty, 0);

  const items: RailItem[] = [
    {
      href: "/pos/register",
      label: m.pos.nav.register.replace(/\s*\(F2\)$/, ""),
      icon: ShoppingBag,
      count: cartQty > 0 ? cartQty : null,
    },
    {
      href: "/pos/held-bills",
      label: m.pos.nav.heldBills,
      icon: FileText,
      count: pos.heldBills.length > 0 ? pos.heldBills.length : null,
    },
    {
      href: "/pos/orders",
      label: m.pos.nav.orders,
      icon: Receipt,
      count: pos.shiftOrders.length > 0 ? pos.shiftOrders.length : null,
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
      count: pos.pendingQueueCount > 0 ? pos.pendingQueueCount : null,
      warn: pos.pendingQueueCount > 0,
    },
  ];

  return (
    <aside
      aria-label="Navigasi Kasir POS"
      className="no-print sticky top-0 hidden h-svh w-[68px] shrink-0 flex-col items-center justify-between border-r border-line bg-[var(--sidebar-bg)] pt-3.5 pb-16 lg:flex"
    >
      <div className="flex flex-col items-center gap-4">
        <Link
          href="/pos/register"
          prefetch={false}
          title="JapraPOS Terminal"
          aria-label="JapraPOS Beranda Kasir"
          className="flex size-10 items-center justify-center rounded-full bg-contrast font-display text-xs font-extrabold tracking-tight text-contrast-ink shadow-sm transition hover:scale-105"
        >
          JP
        </Link>

        <nav className="flex flex-col items-center gap-2" aria-label="Menu utama POS">
          {items.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex size-11 items-center justify-center rounded-2xl transition duration-150",
                  active
                    ? "bg-accent-soft text-accent-text ring-1 ring-accent-border shadow-xs"
                    : "text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {item.count !== null ? (
                  <span
                    className={cn(
                      "absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums shadow-xs",
                      item.warn
                        ? "bg-warning text-[var(--warning-ink)]"
                        : active
                          ? "bg-accent text-accent-ink"
                          : "bg-contrast text-contrast-ink",
                    )}
                  >
                    {item.count > 99 ? "99+" : item.count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2 border-t border-line pt-3">
        <PosThemeToggle />
        <button
          type="button"
          disabled={!pos.bootstrap}
          onClick={(e) => {
            e.currentTarget.blur();
            pos.lockTerminal();
          }}
          title={m.pos.nav.lockTerminal}
          aria-label={m.pos.nav.lockTerminal}
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-muted transition hover:border-line-strong hover:bg-surface-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Lock className="size-4" aria-hidden />
        </button>
      </div>
    </aside>
  );
}
