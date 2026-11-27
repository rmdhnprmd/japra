"use client";

import { PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { formatIdr } from "@japra/shared";
import { CheckCircle2, Plus, Printer } from "lucide-react";

interface CheckoutSuccessViewProps {
  receiptNumber: string;
  totalAmount?: number;
  changeAmount?: number;
  canReprint: boolean;
  onReprint: () => void;
  onNewTransaction: () => void;
}

export function CheckoutSuccessView({
  receiptNumber,
  totalAmount,
  changeAmount,
  canReprint,
  onReprint,
  onNewTransaction,
}: CheckoutSuccessViewProps) {
  const m = usePosMessages();

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl border border-line bg-surface-2 px-4 py-5 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-[var(--positive-border)] bg-tint-mint text-positive">
          <CheckCircle2 className="size-6" aria-hidden />
        </div>
        <h3 className="mt-3 font-display text-lg font-semibold text-ink">Pembayaran Selesai</h3>
        <p className="mt-1 font-mono text-xs text-muted tabular-nums">
          Nomor Struk: <span className="font-semibold text-ink">{receiptNumber}</span>
        </p>

        {typeof totalAmount === "number" ? (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 border-t border-line pt-3 text-xs">
            <div>
              <span className="text-muted">Total Dibayar: </span>
              <span className="font-mono font-bold text-ink tabular-nums">
                {formatIdr(totalAmount)}
              </span>
            </div>
            {typeof changeAmount === "number" && changeAmount > 0 ? (
              <div>
                <span className="text-muted">Kembalian: </span>
                <span className="font-mono font-bold text-positive tabular-nums">
                  {formatIdr(changeAmount)}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2.5">
        {canReprint ? (
          <PosButton
            variant="secondary"
            size="lg"
            leftIcon={<Printer className="size-4" aria-hidden />}
            onClick={onReprint}
            className="flex-1"
          >
            {m.pos.orders.reprint}
          </PosButton>
        ) : null}
        <PosButton
          variant="primary"
          size="lg"
          leftIcon={<Plus className="size-4" aria-hidden />}
          onClick={onNewTransaction}
          className="flex-1"
        >
          Transaksi Baru
        </PosButton>
      </div>
    </div>
  );
}
