"use client";

import { Building2 } from "lucide-react";
import Link from "next/link";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

interface InventoryDetailBranchIdentityProps {
  label: string;
  name?: string | null;
  fallbackName?: string;
  code?: string | null;
  unitName?: string | null;
  framed?: boolean;
  className?: string;
}

/**
 * Reusable branch identity block for Inventory detail sheets (Transfers, Stock Opnames).
 */
export function InventoryDetailBranchIdentity({
  label,
  name,
  fallbackName = "—",
  code,
  unitName,
  framed = false,
  className,
}: InventoryDetailBranchIdentityProps) {
  const resolvedName = name?.trim() || fallbackName;
  const resolvedCode = code?.trim();
  const resolvedUnit = unitName?.trim();

  return (
    <div
      className={cn(
        framed
          ? "rounded-xl border border-line/80 bg-bg/45 px-4 py-4"
          : "min-w-0",
        className,
      )}
    >
      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
        <Building2 className="size-3.5 text-muted/75" aria-hidden />
        <span>{label}</span>
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <p className="truncate text-base font-semibold tracking-tight text-ink">
          {resolvedName}
        </p>
        {resolvedCode ? (
          <ErpStatusBadge tone="neutral" mono shape="rounded">
            {resolvedCode}
          </ErpStatusBadge>
        ) : null}
      </div>
      {resolvedUnit ? (
        <p className="mt-0.5 truncate text-xs text-muted">{resolvedUnit}</p>
      ) : null}
    </div>
  );
}

interface InventoryDetailProductCellProps {
  productId: string;
  productName?: string | null;
  sku?: string | null;
  notes?: string | null;
}

/**
 * Reusable product link, SKU, and optional line note cell for Inventory line tables.
 */
export function InventoryDetailProductCell({
  productId,
  productName,
  sku,
  notes,
}: InventoryDetailProductCellProps) {
  const trimmedNotes = notes?.trim();

  return (
    <>
      <Link
        href={`/inventory/products/${productId}`}
        className="font-medium text-ink transition-colors hover:text-accent hover:underline"
      >
        {productName ?? "Product"}
      </Link>
      {sku ? (
        <div className="mt-0.5 font-mono text-[11px] text-muted">{sku}</div>
      ) : null}
      {trimmedNotes ? (
        <p className="mt-1 text-[11px] text-muted">{trimmedNotes}</p>
      ) : null}
    </>
  );
}
