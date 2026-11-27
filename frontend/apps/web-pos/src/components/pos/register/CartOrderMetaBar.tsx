"use client";

import type { PosOrderType } from "@japra/api-contract";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { cn } from "@japra/ui";
import { Tag } from "lucide-react";

interface CartOrderMetaBarProps {
  orderType: PosOrderType;
  orderLabel: string;
  onChangeOrderType: (type: PosOrderType) => void;
  onChangeOrderLabel: (label: string) => void;
}

const ORDER_TYPE_KEYS: PosOrderType[] = ["DIRECT", "DINE_IN", "TAKEAWAY", "DELIVERY"];

export function CartOrderMetaBar({
  orderType,
  orderLabel,
  onChangeOrderType,
  onChangeOrderLabel,
}: CartOrderMetaBarProps) {
  const m = usePosMessages();
  const activeIndex = Math.max(0, ORDER_TYPE_KEYS.indexOf(orderType));

  return (
    <div className="space-y-2 border-b border-line px-4 py-3">
      <div
        role="radiogroup"
        aria-label="Jenis pesanan"
        className="rounded-full border border-line bg-surface-2 p-1"
      >
        <div className="relative grid grid-cols-4">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 w-1/4 rounded-full bg-contrast shadow-xs transition-transform duration-200 ease-[var(--ease-out)] will-change-transform"
            style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
          />
          {ORDER_TYPE_KEYS.map((key) => {
            const active = orderType === key;
            const label = m.pos.register.orderTypes[key];
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeOrderType(key)}
                className={cn(
                  "relative z-10 cursor-pointer truncate rounded-full px-2 py-1 text-[11px] font-semibold transition-colors duration-200",
                  active ? "text-contrast-ink" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2/65 px-3 py-1.5 transition focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent-soft">
        <Tag className="size-3.5 shrink-0 text-muted" aria-hidden />
        <label htmlFor="pos-order-label" className="sr-only">
          Label Meja atau Antrean
        </label>
        <input
          id="pos-order-label"
          name="pos_order_label"
          type="text"
          maxLength={60}
          value={orderLabel}
          onChange={(e) => onChangeOrderLabel(e.target.value)}
          placeholder={m.pos.register.orderLabelPlaceholder}
          className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-muted/80 focus:outline-none"
        />
      </div>
    </div>
  );
}
