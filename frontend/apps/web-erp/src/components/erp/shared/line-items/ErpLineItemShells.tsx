"use client";

import { Plus, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpLineItemRowShellProps {
  itemLabel: string;
  headerMeta?: ReactNode;
  lineTotal?: number;
  canRemove: boolean;
  disabled?: boolean;
  removeAriaLabel: string;
  removeTitle?: string;
  onRemove: () => void;
  footer?: ReactNode;
  variant?: "card" | "sheet";
  children: ReactNode;
}

export function ErpLineItemRowShell({
  itemLabel,
  headerMeta,
  lineTotal,
  canRemove,
  disabled = false,
  removeAriaLabel,
  removeTitle,
  onRemove,
  footer,
  variant = "card",
  children,
}: ErpLineItemRowShellProps) {
  if (variant === "sheet") {
    return (
      <div className="py-5 first:pt-0 last:pb-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <span className="font-mono text-[11px] font-semibold tracking-wide text-accent">
              {itemLabel}
            </span>
            {headerMeta}
          </div>
          <div className="flex items-center gap-2.5">
            {typeof lineTotal === "number" ? (
              <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                {formatIdr(lineTotal)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onRemove}
              disabled={!canRemove || disabled}
              aria-label={removeAriaLabel}
              title={removeTitle}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted transition hover:bg-danger-soft/70 hover:text-danger-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>

        {children}

        {footer}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-bg/60 p-3.5 transition focus-within:border-accent/60">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-accent">{itemLabel}</span>
        <div className="flex items-center gap-3">
          {typeof lineTotal === "number" ? (
            <span className="font-mono text-[11px] font-medium text-ink">
              Line Total: {formatIdr(lineTotal)}
            </span>
          ) : null}
          <ErpButton
            variant="danger"
            onClick={onRemove}
            disabled={!canRemove || disabled}
            aria-label={removeAriaLabel}
            title={removeTitle}
            className="min-h-7 min-w-7 p-1 hover:opacity-80 disabled:opacity-35"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </ErpButton>
        </div>
      </div>

      {children}

      {footer}
    </div>
  );
}

/**
 * Shared empty-state callout when the active branch has no product SKUs configured yet.
 */
export function ErpEmptyProductCatalogCallout({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-xl border border-line bg-bg/60 p-4 text-xs text-muted", className)}>
      No active product SKUs in this branch.{" "}
      <Link href="/inventory/products/create" className="font-medium text-accent hover:underline">
        Add SKU in Inventory →
      </Link>
    </div>
  );
}

interface ErpLineItemsEditorShellProps {
  icon?: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  headerBorder?: boolean;
  addLabel?: string;
  addDisabled?: boolean;
  onAdd: () => void;
  extraHeaderActions?: ReactNode;
  variant?: "card" | "sheet";
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Shared header + add-line toolbar wrapper for multi-line ERP item editors.
 */
export function ErpLineItemsEditorShell({
  icon: Icon,
  title,
  description,
  headerBorder = false,
  addLabel = "Add Line",
  addDisabled = false,
  onAdd,
  extraHeaderActions,
  variant = "card",
  footer,
  children,
}: ErpLineItemsEditorShellProps) {
  if (variant === "sheet") {
    return (
      <section className="py-7 first:pt-0 last:pb-0">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{description}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {extraHeaderActions}
            <ErpButton
              variant="secondary"
              size="sm"
              rounded="lg"
              disabled={addDisabled}
              onClick={onAdd}
              className="shrink-0 bg-surface px-3"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>{addLabel}</span>
            </ErpButton>
          </div>
        </div>

        <div className="divide-y divide-line/80">{children}</div>

        <div className="mt-4 pt-1">
          <button
            type="button"
            disabled={addDisabled}
            onClick={onAdd}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong/70 py-2 text-xs font-medium text-muted transition hover:border-accent/60 hover:bg-bg/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>{addLabel}</span>
          </button>
        </div>

        {footer}
      </section>
    );
  }

  return (
    <div className={headerBorder ? undefined : "space-y-3"}>
      <div
        className={cn(
          "flex items-center justify-between gap-3",
          headerBorder && "border-b border-line pb-3",
        )}
      >
        <div className={cn(Icon && "flex items-center gap-2")}>
          {Icon ? <Icon className="size-4 shrink-0 text-accent" aria-hidden /> : null}
          <div>
            <p className={cn("font-semibold text-ink", Icon ? "text-sm" : "text-xs")}>{title}</p>
            <p className="text-[11px] text-muted">{description}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {extraHeaderActions}
          <ErpButton
            variant="secondary"
            size="sm"
            disabled={addDisabled}
            onClick={onAdd}
            className="shrink-0"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>{addLabel}</span>
          </ErpButton>
        </div>
      </div>

      <div className={cn("space-y-2.5", headerBorder && "mt-4")}>{children}</div>

      {footer}
    </div>
  );
}
