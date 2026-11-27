"use client";

import { PosBadge, PosButton, PosCard } from "@/components/pos/ui";
import type { OfflineShiftRecord } from "@/lib/pos/indexedDb";
import { formatIdr } from "@japra/shared";
import { Printer } from "lucide-react";

interface ActiveShiftOverviewProps {
  shift: OfflineShiftRecord;
  orderCount: number;
  onPrintSummary: () => void;
}

export function ActiveShiftOverview({ shift, orderCount, onPrintSummary }: ActiveShiftOverviewProps) {
  return (
    <PosCard padding="md" className="flex flex-wrap items-center justify-between gap-4">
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
    </PosCard>
  );
}
