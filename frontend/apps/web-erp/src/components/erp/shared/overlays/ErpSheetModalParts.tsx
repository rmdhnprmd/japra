"use client";

import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { ERP_SPLIT_TEXTAREA_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpLockedCodeBadgeProps {
  code?: string | null;
  title?: string;
  className?: string;
}

/**
 * Compact monospace badge for displaying an editable or unlocked master-record
 * code in a sheet modal header (e.g. an unused COA account code).
 */
export function ErpCodeBadge({
  code,
  title,
  className,
}: ErpLockedCodeBadgeProps) {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return null;

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted",
        className,
      )}
    >
      {normalized}
    </span>
  );
}

/**
 * Compact monospace badge for displaying an immutable master-record code in a
 * sheet modal header (e.g. Customer Code, Supplier Code, SKU).
 */
export function ErpLockedCodeBadge({
  code,
  title = "Code is permanent once registered",
  className,
}: ErpLockedCodeBadgeProps) {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return null;

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted",
        className,
      )}
    >
      <Lock className="size-3" aria-hidden />
      {normalized}
    </span>
  );
}

interface ErpModalDirtyStatusProps {
  canSubmit: boolean;
  isDirty: boolean;
  incompleteLabel?: string;
  dirtyLabel?: string;
  cleanLabel?: string;
}

/**
 * Compact footer status indicator for edit modals: reports missing required
 * fields, pending unsaved edits, or a clean state.
 */
export function ErpModalDirtyStatus({
  canSubmit,
  isDirty,
  incompleteLabel = "Complete all required fields",
  dirtyLabel = "Unsaved changes",
  cleanLabel = "No unsaved changes",
}: ErpModalDirtyStatusProps) {
  if (!canSubmit) {
    return <span>{incompleteLabel}</span>;
  }

  if (isDirty) {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden />
        {dirtyLabel}
      </span>
    );
  }

  return <span>{cleanLabel}</span>;
}

export interface ErpSheetSummaryItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
  tone?: "default" | "positive" | "muted" | "danger";
}

/**
 * Unboxed hairline-divided summary strip for sheet modals (e.g. Current Limit
 * vs Open AR Exposure, or Old vs New stock/price figures) without nested cards.
 */
export function ErpSheetSummaryStrip({
  items,
  className,
}: {
  items: ReadonlyArray<ErpSheetSummaryItem>;
  className?: string;
}) {
  const isFourCol = items.length === 4;

  return (
    <dl
      className={cn(
        "grid gap-y-4",
        isFourCol
          ? "grid-cols-2 gap-x-6 lg:grid-cols-4 lg:gap-x-0 lg:divide-x lg:divide-line"
          : cn("sm:divide-x sm:divide-line", items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"),
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0",
            isFourCol
              ? "lg:px-5 lg:first:pl-0 lg:last:pr-0"
              : "sm:px-5 sm:first:pl-0 sm:last:pr-0",
          )}
        >
          <dt className="text-[11.5px] font-medium text-muted">{item.label}</dt>
          <dd
            className={cn(
              "mt-1 truncate text-base font-semibold tracking-tight",
              item.mono && "font-mono tabular-nums",
              item.tone === "positive"
                ? "text-[var(--tint-ink-mint)]"
                : item.tone === "danger"
                  ? "text-danger"
                  : item.tone === "muted"
                    ? "font-medium text-muted"
                    : "text-ink",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface ErpSheetTotalsSummaryProps {
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  taxLabel?: string;
  totalLabel?: string;
  itemsSummary?: string;
  className?: string;
}

/**
 * Unboxed hairline-divided financial totals section for transactional draft
 * edit modals (Quotation, Sales Order, Purchase Order). Matches the Quiet Luxury
 * typography and mint accent of `ErpDocumentSummaryRail` and `ErpDetailFinancialBlock`.
 */
export function ErpSheetTotalsSummary({
  subtotal,
  discount = 0,
  tax,
  total,
  taxLabel = "Estimated PPN",
  totalLabel = "Grand Total",
  itemsSummary,
  className,
}: ErpSheetTotalsSummaryProps) {
  return (
    <section className={cn("py-6 first:pt-0 last:pb-0", className)}>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-8">
        <dl className="space-y-1.5 text-xs sm:max-w-xs">
          <div className="flex items-baseline justify-between gap-6">
            <dt className="text-muted">Subtotal</dt>
            <dd className="font-mono font-medium text-ink tabular-nums">
              {formatIdr(subtotal)}
            </dd>
          </div>
          {discount > 0 ? (
            <div className="flex items-baseline justify-between gap-6">
              <dt className="text-muted">Discount</dt>
              <dd className="font-mono font-medium text-danger-ink tabular-nums">
                −{formatIdr(discount)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-6">
            <dt className="text-muted">{taxLabel}</dt>
            <dd className="font-mono font-medium text-ink tabular-nums">
              {formatIdr(tax)}
            </dd>
          </div>
        </dl>

        <div className="border-t border-line/70 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8 sm:text-right">
          <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              total < 0 ? "text-danger" : "text-[var(--tint-ink-mint)]",
            )}
          >
            {formatIdr(total)}
          </p>
          {itemsSummary ? (
            <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
              {itemsSummary}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export interface ErpSheetReasonFieldProps {
  id: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  rows?: number;
  disabled?: boolean;
  required?: boolean;
}

/**
 * Reusable reason-gated textarea field for confirmation modals (e.g., GRN
 * reversal, voiding, or rejection workflows) styled with Quiet Luxury split controls.
 */
export function ErpSheetReasonField({
  id,
  name = "reason",
  label = "Reason",
  value,
  onChange,
  placeholder,
  minLength = 3,
  maxLength = 500,
  rows = 3,
  disabled = false,
  required = true,
}: ErpSheetReasonFieldProps) {
  const trimmedLength = value.trim().length;

  return (
    <ErpFormField
      htmlFor={id}
      label={label}
      required={required}
      labelAction={
        <span className="font-mono text-[11px] tabular-nums text-muted">
          {trimmedLength < minLength
            ? `Min. ${minLength} chars`
            : `${value.length}/${maxLength}`}
        </span>
      }
    >
      <ErpTextarea
        id={id}
        name={name}
        rows={rows}
        required={required}
        maxLength={maxLength}
        rounded="xl"
        noMargin
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={ERP_SPLIT_TEXTAREA_CLASS}
      />
    </ErpFormField>
  );
}
