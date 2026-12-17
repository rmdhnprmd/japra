"use client";

import type { SalesInvoiceArRecentReferenceDto } from "@japra/api-contract";
import { ChevronDown } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { Spinner } from "@/components/shared/Spinner";
import { cn } from "@/lib/utils";
import { SalesInvoiceArReferenceDropdown } from "./SalesInvoiceArReferenceDropdown";

export { SalesInvoiceArReferenceStatusBanner } from "./SalesInvoiceArReferenceStatusBanner";

interface SalesInvoiceArReferencePickerProps {
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectRecent: (item: SalesInvoiceArRecentReferenceDto) => void;
  recentReferences: SalesInvoiceArRecentReferenceDto[];
  checkingReference: boolean;
  variant: "card" | "sheet";
}

export function SalesInvoiceArReferencePicker({
  id,
  ariaLabel = "Transfer or bank statement reference",
  placeholder = "Transfer / Bank Statement Ref",
  value,
  onChange,
  onSelectRecent,
  recentReferences,
  checkingReference,
  variant,
}: SalesInvoiceArReferencePickerProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const needle = value.trim().toLowerCase();
    if (!needle) return recentReferences;
    return recentReferences.filter(
      (item) =>
        item.reference.toLowerCase().includes(needle) ||
        item.invoice_numbers.some((num) => num.toLowerCase().includes(needle)),
    );
  }, [recentReferences, value]);

  const showDropdown = open && filtered.length > 0;
  const hasRecent = recentReferences.length > 0;

  function handleSelect(item: SalesInvoiceArRecentReferenceDto) {
    onSelectRecent(item);
    setOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <ErpInput
          id={id}
          name={id ? "transfer_reference" : undefined}
          aria-label={ariaLabel}
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          sizeVariant={variant === "card" ? "compact" : "default"}
          noMargin
          mono
          required
          value={value}
          onFocus={() => {
            if (hasRecent) setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setActiveIndex(-1);
            if (hasRecent) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!showDropdown) {
              if (e.key === "ArrowDown" && hasRecent) {
                setOpen(true);
                setActiveIndex(0);
              }
              return;
            }
            if (e.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((prev) =>
                prev < filtered.length - 1 ? prev + 1 : 0,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((prev) =>
                prev > 0 ? prev - 1 : filtered.length - 1,
              );
            } else if (e.key === "Enter" && activeIndex >= 0 && filtered[activeIndex]) {
              e.preventDefault();
              handleSelect(filtered[activeIndex]);
            }
          }}
          placeholder={placeholder}
          className={cn(
            variant === "sheet" ? ERP_SPLIT_INPUT_CLASS : "bg-surface text-xs",
            (hasRecent || checkingReference) && "pr-8",
          )}
        />

        {checkingReference ? (
          <span
            className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-muted"
            aria-hidden
          >
            <Spinner className="size-3.5" />
          </span>
        ) : hasRecent ? (
          <ErpButton
            variant="ghost"
            size="xs"
            tabIndex={-1}
            aria-label="Toggle recent customer transfer references"
            onClick={() => setOpen((prev) => !prev)}
            className="absolute inset-y-0 right-1.5 h-auto px-1 py-0 hover:bg-transparent"
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                showDropdown && "rotate-180",
              )}
              aria-hidden
            />
          </ErpButton>
        ) : null}
      </div>

      <SalesInvoiceArReferenceDropdown
        open={showDropdown}
        onClose={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
        dismissRefs={[containerRef]}
        items={filtered}
        value={value}
        activeIndex={activeIndex}
        onSelect={handleSelect}
      />
    </div>
  );
}
