"use client";

import type { ReactNode } from "react";

interface ErpDocumentCardProps {
  documentNumber: string;
  badges?: ReactNode;
  subtitle: ReactNode;
  meta?: ReactNode;
  totalAmount?: ReactNode;
  breakdown?: ReactNode;
  headerRight?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  afterFooter?: ReactNode;
}

/**
 * Standardized 3-section ERP document card (Header -> Line Item Rows -> Action Footer)
 * shared across Purchasing and Sales module list views.
 */
export function ErpDocumentCard({
  documentNumber,
  badges,
  subtitle,
  meta,
  totalAmount,
  breakdown,
  headerRight,
  children,
  footer,
  afterFooter,
}: ErpDocumentCardProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs font-semibold text-accent">{documentNumber}</p>
            {badges}
          </div>
          <p className="mt-1.5 text-xs font-medium text-ink">{subtitle}</p>
          {meta ? <p className="mt-1 text-[11px] text-muted">{meta}</p> : null}
        </div>

        {headerRight ??
          (totalAmount !== undefined ? (
            <div className="text-right">
              <p className="font-mono text-xs font-semibold text-ink">{totalAmount}</p>
              {breakdown ? <p className="mt-1 font-mono text-[10px] text-muted">{breakdown}</p> : null}
            </div>
          ) : null)}
      </div>

      {children ? <div className="mt-4 space-y-2 text-xs">{children}</div> : null}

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
