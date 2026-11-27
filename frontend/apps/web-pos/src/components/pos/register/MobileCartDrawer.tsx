"use client";

import { PosDrawer } from "@/components/pos/ui";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { ShoppingBag, X } from "lucide-react";
import { CartSummaryPanel } from "./CartSummaryPanel";

interface MobileCartDrawerProps {
  pos: PosSessionContextValue;
  open: boolean;
  checkoutBlocked: boolean;
  onOpen: () => void;
  onClose: () => void;
  onHold: () => void;
  onCheckout: () => void;
}

export function MobileCartDrawer({
  pos,
  open,
  checkoutBlocked,
  onOpen,
  onClose,
  onHold,
  onCheckout,
}: MobileCartDrawerProps) {
  const totalItemsQty = pos.cartLines.reduce((sum, l) => sum + l.qty, 0);

  return (
    <>
      <div className="fixed inset-x-0 bottom-3 z-30 flex justify-center px-4 lg:hidden">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-h-12 w-full max-w-md cursor-pointer items-center justify-between gap-3 rounded-full bg-contrast px-5 py-2.5 text-contrast-ink shadow-[var(--shadow-elevated)] transition active:scale-[0.99]"
        >
          <span className="flex items-center gap-2 text-xs font-bold">
            <ShoppingBag className="size-4" aria-hidden />
            <span>
              {pos.activeBillLabel ?? "Keranjang"} · {totalItemsQty} item
            </span>
          </span>
          <span className="font-mono text-sm font-extrabold tabular-nums">
            {formatIdr(pos.cartTotals.grandTotal)}
          </span>
        </button>
      </div>

      <PosDrawer open={open} onClose={onClose} side="bottom" ariaLabel="Keranjang belanja kasir">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="font-display text-sm font-bold text-ink">
            {pos.activeBillLabel ?? "Pesanan Aktif"}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="inline-flex size-8 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="max-h-[78svh] overflow-y-auto p-3">
          <CartSummaryPanel
            pos={pos}
            checkoutBlocked={checkoutBlocked}
            onHold={onHold}
            onCheckout={onCheckout}
            showHeader={false}
          />
        </div>
      </PosDrawer>
    </>
  );
}
