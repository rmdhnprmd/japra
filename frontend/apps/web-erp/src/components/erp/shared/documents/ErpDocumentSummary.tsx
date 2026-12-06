"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  ErpFormSectionCard,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpSummaryRowItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
  bold?: boolean;
}

interface ErpDocumentSummaryCardProps {
  icon: LucideIcon;
  title: string;
  rows: ReadonlyArray<ErpSummaryRowItem>;
  totalSection?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  cancelHref: string;
  cancelLabel?: string;
}

/**
 * Standardized sticky summary card used in two-column ERP document creation flows.
 */
export function ErpDocumentSummaryCard({
  icon,
  title,
  rows,
  totalSection,
  children,
  actions,
  cancelHref,
  cancelLabel = "Cancel",
}: ErpDocumentSummaryCardProps) {
  return (
    <ErpFormSectionCard icon={icon} title={title}>
      <dl className="mt-4 space-y-2.5 text-xs">
        {rows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-2">
            <dt className="text-muted">{row.label}</dt>
            <dd
              className={`text-right text-ink ${row.mono ? "font-mono" : ""} ${
                row.bold ? "font-semibold" : "font-medium"
              }`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {totalSection ? (
        <div className="mt-4 border-t border-line pt-4 font-mono text-xs">{totalSection}</div>
      ) : null}

      {children}

      <div className="mt-5 space-y-2.5">
        {actions}
        <ErpLinkButton
          href={cancelHref}
          variant="ghost"
          rounded="xl"
          fullWidth
        >
          {cancelLabel}
        </ErpLinkButton>
      </div>
    </ErpFormSectionCard>
  );
}

interface ErpFormAsideNoticeProps {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}

/**
 * Secondary contextual callout placed below the summary card in ERP create sidebars.
 */
export function ErpFormAsideNotice({ icon: Icon, title, children }: ErpFormAsideNoticeProps) {
  return (
    <div className="rounded-2xl border border-line bg-bg/60 p-4 text-[11px] text-muted">
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <p>
          <strong className="text-ink">{title}:</strong> {children}
        </p>
      </div>
    </div>
  );
}

interface ErpDocumentTotalsBreakdownProps {
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  taxLabel?: string;
  totalLabel?: string;
}

/**
 * Standardized Subtotal / Discount / PPN / Grand Total breakdown block for ERP document sidebars.
 */
export function ErpDocumentTotalsBreakdown({
  subtotal,
  discount = 0,
  tax,
  total,
  taxLabel = "Est. Tax (PPN)",
  totalLabel = "Grand Total",
}: ErpDocumentTotalsBreakdownProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-muted">
        <span>Subtotal</span>
        <span>{formatIdr(subtotal)}</span>
      </div>
      {discount > 0 ? (
        <div className="flex items-center justify-between text-muted">
          <span>Discount</span>
          <span>-{formatIdr(discount)}</span>
        </div>
      ) : null}
      <div className="flex items-center justify-between text-muted">
        <span>{taxLabel}</span>
        <span>{formatIdr(tax)}</span>
      </div>
      <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
        <span>{totalLabel}</span>
        <span>{formatIdr(total)}</span>
      </div>
    </div>
  );
}

interface ErpModalTotalsBarProps {
  subtotal: number;
  tax: number;
  total: number;
  subtotalLabel?: string;
  taxLabel?: string;
  totalLabel?: string;
}

/**
 * Compact horizontal totals bar used above the footer in draft document edit modals.
 */
export function ErpModalTotalsBar({
  subtotal,
  tax,
  total,
  subtotalLabel = "Subtotal",
  taxLabel = "Est. Tax",
  totalLabel = "Grand Total",
}: ErpModalTotalsBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg/60 px-3 py-2.5 font-mono text-[11px]">
      <span className="text-muted">
        {subtotalLabel} {formatIdr(subtotal)} + {taxLabel} {formatIdr(tax)}
      </span>
      <span className="text-xs font-semibold text-ink">
        {totalLabel} {formatIdr(total)}
      </span>
    </div>
  );
}

interface ErpDocumentSummarySidebarProps extends ErpDocumentSummaryCardProps {
  asideNotice?: ReactNode;
}

/**
 * Sticky right-hand sidebar wrapper combining `ErpDocumentSummaryCard` and optional contextual notices.
 */
export function ErpDocumentSummarySidebar({
  asideNotice,
  ...cardProps
}: ErpDocumentSummarySidebarProps) {
  return (
    <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
      <ErpDocumentSummaryCard {...cardProps} />
      {asideNotice}
    </aside>
  );
}

/**
 * Shared neutral notes callout rendered below line-items tables on ERP detail pages.
 */
export function ErpDocumentNotesCallout({ notes }: { notes?: string | null }) {
  if (!notes) return null;

  return (
    <ErpCallout tone="neutral" size="sm">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
        <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{notes}</p>
      </div>
    </ErpCallout>
  );
}
