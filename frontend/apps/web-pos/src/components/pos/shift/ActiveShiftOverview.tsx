"use client";

import { PosBadge, PosButton, PosCard } from "@/components/pos/ui";
import type { OfflineOrderRecord, OfflineShiftRecord } from "@/lib/pos/indexedDb";
import { computeShiftChannelBreakdown } from "@/lib/pos/posCheckoutActions";
import { formatIdr } from "@japra/shared";
import { Printer } from "lucide-react";

interface ActiveShiftOverviewProps {
  shift: OfflineShiftRecord;
  orderCount: number;
  shiftOrders?: readonly OfflineOrderRecord[];
  onPrintSummary: () => void;
}

export function ActiveShiftOverview({
  shift,
  orderCount,
  shiftOrders = [],
  onPrintSummary,
}: ActiveShiftOverviewProps) {
  const breakdown = computeShiftChannelBreakdown(shiftOrders);

  return (
    <PosCard padding="md" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-ink">{shift.shift_number}</span>
            <PosBadge tone="positive">SHIFT AKTIF</PosBadge>
            {shift.is_cover_shift ? <PosBadge tone="warning">COVER SHIFT</PosBadge> : null}
          </div>
          <p className="text-xs text-muted">
            Kasir: <span className="font-medium text-ink">{shift.cashier_name ?? "Kasir"}</span> ·{" "}
            Modal Awal:{" "}
            <span className="font-mono font-semibold text-ink tabular-nums">
              {formatIdr(shift.opening_cash_float)}
            </span>{" "}
            · Transaksi:{" "}
            <span className="font-mono font-semibold text-ink tabular-nums">{orderCount} struk</span>
          </p>
        </div>

        <PosButton
          variant="secondary"
          size="md"
          leftIcon={<Printer className="size-4" aria-hidden />}
          onClick={onPrintSummary}
        >
          Cetak Ringkasan Shift
        </PosButton>
      </div>

      {breakdown.length > 0 ? (
        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-3">
          {breakdown.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-xs"
            >
              <div className="truncate font-semibold text-ink">{item.channelName}</div>
              <div className="mt-0.5 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-[11px] text-muted">{item.txCount}x</span>
                <span className="font-bold text-ink">{formatIdr(item.grossAmount)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </PosCard>
  );
}
