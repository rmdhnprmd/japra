"use client";

import { usePosRegisterSearch } from "@/components/pos/register/PosRegisterSearchContext";
import { PosThemeToggle } from "@/components/pos/theme/PosThemeToggle";
import { PosBadge } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { ArrowLeft, Menu, Search, X } from "lucide-react";
import { PosSyncStatusPill } from "./PosSyncStatusPill";
import { formatIndonesiaTzAbbr, getActorInitials } from "./posFormatters";

interface PosTopBarProps {
  pos: PosSessionContextValue;
  isRegisterRoute: boolean;
  coverCountdown: { expired: boolean; label: string } | null;
  showBackToErp: boolean;
  backHref: string;
  backLabel: string;
  onOpenDrawer: () => void;
}

export function PosTopBar({
  pos,
  isRegisterRoute,
  coverCountdown,
  showBackToErp,
  backHref,
  backLabel,
  onOpenDrawer,
}: PosTopBarProps) {
  const m = usePosMessages();
  const regSearch = usePosRegisterSearch();
  const branchName = pos.bootstrap?.branch.name ?? "JapraPOS";
  const tzLabel = formatIndonesiaTzAbbr(pos.bootstrap?.branch.timezone);
  const actorName = pos.bootstrap?.actor.full_name ?? "Kasir";

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-glass backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-2.5 px-3 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Buka menu navigasi kasir"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-line-strong hover:bg-surface-2 lg:hidden"
          >
            <Menu className="size-4.5" aria-hidden />
          </button>

          {isRegisterRoute && regSearch ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                regSearch.submitBarcode();
              }}
              className="flex min-w-0 flex-1 max-w-xs sm:max-w-sm xl:max-w-md items-center gap-2 rounded-full border border-line bg-surface-2/85 px-3.5 py-2 transition focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent-soft"
            >
              <Search className="size-4 shrink-0 text-muted" aria-hidden />
              <label htmlFor="pos-barcode-search" className="sr-only">
                {m.pos.register.searchPlaceholder}
              </label>
              <input
                id="pos-barcode-search"
                name="pos_barcode_search"
                type="text"
                autoComplete="off"
                value={regSearch.searchQuery}
                onChange={(e) => regSearch.setSearchQuery(e.target.value)}
                placeholder={m.pos.register.searchPlaceholder}
                className="min-w-0 flex-1 truncate bg-transparent text-xs text-ink placeholder:truncate placeholder:text-muted/80 focus:outline-none sm:text-sm"
              />
              {regSearch.searchQuery ? (
                <button
                  type="button"
                  onClick={() => regSearch.setSearchQuery("")}
                  aria-label="Bersihkan pencarian produk"
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-3 hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : (
                <kbd className="hidden rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-muted sm:inline-block">
                  F2
                </kbd>
              )}
            </form>
          ) : (
            <div className="min-w-0 leading-tight">
              <p className="truncate font-display text-sm font-bold text-ink">{branchName}</p>
              <p className="truncate font-mono text-[11px] text-muted">{tzLabel} · Kasir POS</p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {pos.bootstrap ? (
            <PosBadge
              tone={
                coverCountdown?.expired
                  ? "danger"
                  : coverCountdown
                    ? "warning"
                    : pos.activeShift
                      ? "positive"
                      : "warning"
              }
              className="hidden sm:inline-flex"
            >
              {coverCountdown ? coverCountdown.label : pos.activeShift ? "Shift Aktif" : "Belum Buka"}
            </PosBadge>
          ) : null}

          <PosSyncStatusPill
            ready={pos.ready}
            syncState={pos.syncState}
            pendingCount={pos.pendingQueueCount}
          />

          {showBackToErp ? (
            <a
              href={backHref}
              className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted transition hover:border-line-strong hover:text-ink xl:inline-flex"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>{backLabel}</span>
            </a>
          ) : null}

          <div className="hidden sm:block lg:hidden">
            <PosThemeToggle />
          </div>

          {pos.bootstrap ? (
            <button
              type="button"
              onClick={onOpenDrawer}
              title={actorName}
              aria-label={`Profil kasir ${actorName}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface p-1 xl:pr-3 text-xs font-semibold text-ink transition hover:border-line-strong hover:bg-surface-2"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-contrast font-mono text-[11px] font-bold text-contrast-ink">
                {getActorInitials(actorName)}
              </span>
              <span className="hidden max-w-[110px] truncate xl:inline">{actorName}</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
