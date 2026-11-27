"use client";

import { PosBadge, PosDrawer } from "@/components/pos/ui";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { X } from "lucide-react";
import { PosDrawerFooter } from "./PosDrawerFooter";
import { PosNavLinks } from "./PosNavLinks";

interface PosNavDrawerProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  pos: PosSessionContextValue;
  showBackToErp: boolean;
  backHref: string;
  backLabel: string;
}

export function PosNavDrawer({
  open,
  onClose,
  pathname,
  pos,
  showBackToErp,
  backHref,
  backLabel,
}: PosNavDrawerProps) {
  const branchName = pos.bootstrap?.branch.name ?? "JapraPOS";

  return (
    <PosDrawer open={open} onClose={onClose} side="left" ariaLabel="Menu navigasi Kasir POS">
      <div className="flex h-full flex-col justify-between p-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-contrast font-display text-xs font-extrabold text-contrast-ink">
                JP
              </span>
              <div className="min-w-0 leading-tight">
                <p className="font-display text-sm font-bold text-ink">JapraPOS</p>
                <p className="truncate font-mono text-[11px] text-muted">{branchName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu navigasi"
              className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-muted transition hover:text-ink"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <PosNavLinks
            pathname={pathname}
            cartCount={pos.cartLines.reduce((sum, l) => sum + l.qty, 0)}
            heldBillsCount={pos.heldBills.length}
            shiftOrdersCount={pos.shiftOrders.length}
            pendingOrdersCount={pos.pendingQueueCount}
            onNavigate={onClose}
          />

          {pos.bootstrap ? (
            <div className="flex items-center justify-between rounded-2xl border border-line bg-surface p-3 text-xs">
              <span className="text-muted">Status Shift</span>
              <PosBadge tone={pos.activeShift ? "positive" : "warning"}>
                {pos.activeShift ? "Shift Aktif" : "Belum Buka"}
              </PosBadge>
            </div>
          ) : null}
        </div>

        <PosDrawerFooter
          pos={pos}
          showBackToErp={showBackToErp}
          backHref={backHref}
          backLabel={backLabel}
          onClose={onClose}
        />
      </div>
    </PosDrawer>
  );
}
