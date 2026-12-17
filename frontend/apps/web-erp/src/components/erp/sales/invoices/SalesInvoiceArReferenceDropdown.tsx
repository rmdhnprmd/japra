"use client";

import type { SalesInvoiceArRecentReferenceDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { History } from "lucide-react";
import type { RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import { cn } from "@/lib/utils";

interface SalesInvoiceArReferenceDropdownProps {
  open: boolean;
  onClose: () => void;
  dismissRefs?: ReadonlyArray<RefObject<HTMLElement | null>>;
  items: SalesInvoiceArRecentReferenceDto[];
  value: string;
  activeIndex: number;
  onSelect: (item: SalesInvoiceArRecentReferenceDto) => void;
}

export function SalesInvoiceArReferenceDropdown({
  open,
  onClose,
  dismissRefs,
  items,
  value,
  activeIndex,
  onSelect,
}: SalesInvoiceArReferenceDropdownProps) {
  return (
    <ErpPopover
      open={open}
      onClose={onClose}
      dismissRefs={dismissRefs}
      role="dialog"
      ariaLabel="Recent transfer references for this customer"
      className="left-0 right-0 mt-1.5 overflow-hidden rounded-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line/70 bg-surface-2/50 px-3 py-1.5 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <History className="size-3" aria-hidden />
          Recent for this customer
        </span>
        <span className="text-[10.5px]">Click to reuse</span>
      </div>
      <ul
        role="listbox"
        aria-label="Recent transfer references for this customer"
        className="max-h-52 divide-y divide-line/50 overflow-y-auto"
      >
        {items.map((item, idx) => {
          const isSelected =
            value.trim().toLowerCase() === item.reference.toLowerCase();
          const isHighlighted = idx === activeIndex;
          return (
            <li key={item.reference}>
              <ErpButton
                variant="ghost"
                fullWidth
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(item);
                }}
                className={cn(
                  "flex-col items-stretch justify-start gap-0.5 rounded-none px-3 py-2 text-left font-normal",
                  isHighlighted
                    ? "bg-accent/10 hover:bg-accent/10"
                    : isSelected
                      ? "bg-surface-2/60"
                      : "hover:bg-surface-2/50",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold text-ink">
                    {item.reference}
                  </span>
                  <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
                    {item.invoice_count}{" "}
                    {item.invoice_count === 1 ? "inv" : "invs"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                  <span className="truncate font-mono">
                    {item.invoice_numbers.join(", ")}
                    {item.invoice_count > item.invoice_numbers.length
                      ? ` +${item.invoice_count - item.invoice_numbers.length}`
                      : ""}
                  </span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {formatIdr(item.total_paid)}
                  </span>
                </div>
              </ErpButton>
            </li>
          );
        })}
      </ul>
    </ErpPopover>
  );
}
