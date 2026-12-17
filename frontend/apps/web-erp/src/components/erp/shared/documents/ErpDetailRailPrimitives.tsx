"use client";

import type { ReactNode } from "react";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpDetailRailProps {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Reusable sticky right-hand dossier rail for master-record detail sheets.
 * Separated by a single vertical hairline with a quiet tinted surface—no nested cards.
 */
export function ErpDetailRail({
  children,
  footer,
  className,
}: ErpDetailRailProps) {
  return (
    <aside
      className={cn(
        "flex min-w-0 flex-col border-t border-line bg-bg/55 px-5 py-6 sm:px-7 sm:py-7 lg:border-t-0 lg:border-l lg:px-7 lg:py-8",
        className,
      )}
    >
      <div className="flex flex-1 flex-col lg:sticky lg:top-6">
        <div className="divide-y divide-line">{children}</div>
        {footer ? (
          <div className="mt-auto border-t border-line pt-6">{footer}</div>
        ) : null}
      </div>
    </aside>
  );
}

export interface ErpDetailRailSectionProps {
  title?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Single hairline-separated section inside ErpDetailRail.
 */
export function ErpDetailRailSection({
  title,
  className,
  children,
}: ErpDetailRailSectionProps) {
  return (
    <section className={cn("py-6 first:pt-0 last:pb-0", className)}>
      {title ? (
        <h3 className="mb-3.5 text-[13px] font-semibold tracking-tight text-ink">
          {title}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

export interface ErpDetailSpecRow {
  label: string;
  value: ReactNode;
  mono?: boolean;
  tone?: "default" | "positive" | "muted" | "danger" | "warning";
  avatar?: {
    src?: string | null;
    name: string;
  };
}

/**
 * Clean key-value specification list for financial and operational totals inside ErpDetailRail.
 */
export function ErpDetailSpecList({
  rows,
  className,
}: {
  rows: ReadonlyArray<ErpDetailSpecRow>;
  className?: string;
}) {
  return (
    <dl className={cn("space-y-2.5 text-xs", className)}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "flex justify-between gap-4",
            row.avatar ? "items-center" : "items-baseline",
          )}
        >
          <dt className="shrink-0 text-muted">{row.label}</dt>
          <dd
            className={cn(
              "flex min-w-0 items-center justify-end gap-1.5 text-right font-medium",
              row.mono && "font-mono tabular-nums",
              row.tone === "positive"
                ? "text-[var(--tint-ink-mint)]"
                : row.tone === "danger"
                  ? "text-danger"
                  : row.tone === "warning"
                    ? "text-[var(--tint-ink-amber)]"
                    : row.tone === "muted"
                      ? "font-normal text-muted"
                      : "text-ink",
            )}
          >
            {row.avatar ? (
              <ErpUserAvatar
                src={row.avatar.src}
                name={row.avatar.name}
                size="xs"
              />
            ) : null}
            <span className="truncate">{row.value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface ErpDetailFinancialBlockProps {
  totalLabel?: string;
  total: number;
  totalTone?: "default" | "danger" | "muted";
  summaryText?: ReactNode;
  subtotal?: number;
  discount?: number;
  tax?: number;
  taxLabel?: string;
  breakdownRows?: ReadonlyArray<ErpDetailSpecRow>;
  extraRows?: ReadonlyArray<ErpDetailSpecRow>;
  className?: string;
}

/**
 * Reusable Quiet Luxury financial summary block for transactional document detail rails
 * (Quotation, Sales Order, Sales Invoice, Credit Note, Purchase Order, GRN).
 * Mirrors `ErpDocumentSummaryRail` with bold tabular grand total and hairline breakdown.
 */
export function ErpDetailFinancialBlock({
  totalLabel = "Grand Total",
  total,
  totalTone,
  summaryText,
  subtotal = 0,
  discount = 0,
  tax = 0,
  taxLabel = "Tax (PPN)",
  breakdownRows,
  extraRows,
  className,
}: ErpDetailFinancialBlockProps) {
  const defaultBreakdownRows: ErpDetailSpecRow[] = [
    { label: "Subtotal", value: formatIdr(subtotal), mono: true },
    ...(discount > 0
      ? [
          {
            label: "Discount",
            value: `−${formatIdr(discount)}`,
            mono: true,
            tone: "danger" as const,
          },
        ]
      : []),
    { label: taxLabel, value: formatIdr(tax), mono: true },
  ];

  const resolvedRows: ErpDetailSpecRow[] = [
    ...(breakdownRows ?? defaultBreakdownRows),
    ...(extraRows ?? []),
  ];

  const totalClass =
    totalTone === "danger"
      ? "text-danger"
      : totalTone === "muted"
        ? "text-muted line-through decoration-line"
        : total < 0
          ? "text-danger"
          : "text-[var(--tint-ink-mint)]";

  return (
    <div className={className}>
      <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
          totalClass,
        )}
      >
        {formatIdr(total)}
      </p>
      {summaryText ? (
        <p className="mt-1 font-mono text-[11px] tabular-nums text-muted">
          {summaryText}
        </p>
      ) : null}

      <ErpDetailSpecList
        rows={resolvedRows}
        className="mt-4 border-t border-line/70 pt-3.5"
      />
    </div>
  );
}

export interface ErpDetailSettlementBarProps {
  label?: string;
  paidAmount: number;
  totalAmount: number;
  isOverdue?: boolean;
  className?: string;
}

/**
 * Hairline-separated settlement progress indicator for AP/AR detail rails.
 */
export function ErpDetailSettlementBar({
  label = "Settlement",
  paidAmount,
  totalAmount,
  isOverdue = false,
  className,
}: ErpDetailSettlementBarProps) {
  const settledPercent =
    totalAmount > 0
      ? Math.min(100, Math.max(0, Math.round((paidAmount / totalAmount) * 100)))
      : 0;

  return (
    <div className={cn("mt-4 border-t border-line/70 pt-3.5", className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono font-medium tabular-nums text-ink">
          {settledPercent}%
        </span>
      </div>
      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={settledPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} progress`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            settledPercent >= 100
              ? "bg-[var(--tint-ink-mint)]"
              : isOverdue
                ? "bg-warning"
                : "bg-accent",
          )}
          style={{ width: `${settledPercent}%` }}
        />
      </div>
    </div>
  );
}

export interface ErpDetailStatItem {
  label: string;
  value: ReactNode;
}

/**
 * Hairline-divided horizontal stat strip replacing nested rounded mini-cards.
 */
export function ErpDetailStatStrip({
  items,
  className,
}: {
  items: ReadonlyArray<ErpDetailStatItem>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid divide-x divide-line border-t border-line pt-4",
        items.length === 2
          ? "grid-cols-2"
          : items.length === 4
            ? "grid-cols-4"
            : "grid-cols-3",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-2 text-center first:pl-0 last:pr-0">
          <p className="font-mono text-base font-semibold tracking-tight tabular-nums text-ink">
            {item.value}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">{item.label}</p>
        </div>
      ))}
    </div>
  );
}
