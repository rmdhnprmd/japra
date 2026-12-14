"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { cn } from "@/lib/utils";

interface ErpDocumentCardProps {
  documentNumber?: ReactNode;
  badges?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  creatorSlot?: ReactNode;
  totalAmount?: ReactNode;
  breakdown?: ReactNode;
  headerRight?: ReactNode;
  summarySlot?: ReactNode;
  detailHref?: string;
  detailLabel?: string;
  quickActions?: ErpRowActionItem[];
  quickActionsAriaLabel?: string;
  className?: string;
  children?: ReactNode;
  footer?: ReactNode;
  afterFooter?: ReactNode;
}

/**
 * Standardized ERP document card supporting both classic expanded mode and
 * compact summary mode (`summarySlot` + `detailHref` + `quickActions` overflow menu).
 */
export function ErpDocumentCard({
  documentNumber,
  badges,
  subtitle,
  meta,
  creatorSlot,
  totalAmount,
  breakdown,
  headerRight,
  summarySlot,
  detailHref,
  detailLabel = "Details",
  quickActions,
  quickActionsAriaLabel = "Quick document actions",
  className,
  children,
  footer,
  afterFooter,
}: ErpDocumentCardProps) {
  const hasTopRow = Boolean(documentNumber || badges);
  const hasCompactFooter = Boolean(summarySlot || detailHref || (quickActions && quickActions.length > 0));

  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-line-strong/80",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {hasTopRow ? (
            <div className="flex flex-wrap items-center gap-2">
              {documentNumber ? (
                <p className="font-mono text-xs font-semibold text-accent">{documentNumber}</p>
              ) : null}
              {badges}
            </div>
          ) : null}
          {subtitle ? (
            <div className={cn("text-xs font-medium text-ink", hasTopRow && "mt-1.5")}>
              {subtitle}
            </div>
          ) : null}
          {meta ? (
            <p className={cn("text-[11px] text-muted", (hasTopRow || subtitle) && "mt-1")}>
              {meta}
            </p>
          ) : null}
          {creatorSlot ? (
            <div className={cn((hasTopRow || subtitle || meta) && "mt-2")}>
              {creatorSlot}
            </div>
          ) : null}
        </div>

        {headerRight ??
          (totalAmount !== undefined ? (
            <div className="ml-auto max-w-full text-right">
              <p className="font-mono text-xs font-semibold text-ink">{totalAmount}</p>
              {breakdown ? <div className="mt-1 font-mono text-[10px] text-muted">{breakdown}</div> : null}
            </div>
          ) : null)}
      </div>

      {children ? <div className="mt-4 space-y-2 text-xs">{children}</div> : null}

      {hasCompactFooter ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3.5">
          <div className="min-w-0 text-xs text-muted">{summarySlot}</div>
          <div className="flex items-center gap-2">
            {quickActions && quickActions.length > 0 ? (
              <ErpRowActionMenu ariaLabel={quickActionsAriaLabel} items={quickActions} />
            ) : null}
            {detailHref ? (
              <ErpLinkButton
                href={detailHref}
                variant="secondary"
                size="sm"
                rounded="lg"
                className="gap-1.5"
              >
                <span>{detailLabel}</span>
                <ArrowRight className="size-3.5" aria-hidden />
              </ErpLinkButton>
            ) : null}
          </div>
        </div>
      ) : null}

      {footer}
      {afterFooter}
    </div>
  );
}

interface ErpDocumentCardLineRowProps {
  sku?: string | null;
  name: ReactNode;
  metrics: ReactNode;
}

/**
 * Standardized item breakdown row displayed inside an ErpDocumentCard.
 */
export function ErpDocumentCardLineRow({ sku, name, metrics }: ErpDocumentCardLineRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3.5 py-2">
      <span>
        {sku ? <span className="font-mono text-accent">{sku} </span> : null}
        {name}
      </span>
      <span className="font-mono text-[11px] text-muted">{metrics}</span>
    </div>
  );
}
