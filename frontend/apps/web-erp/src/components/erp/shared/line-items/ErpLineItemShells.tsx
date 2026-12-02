"use client";

import { Plus, Trash2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpLineItemRowShellProps {
  itemLabel: string;
  lineTotal?: number;
  canRemove: boolean;
  disabled?: boolean;
  removeAriaLabel: string;
  removeTitle?: string;
  onRemove: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

export function ErpLineItemRowShell({
  itemLabel,
  lineTotal,
  canRemove,
  disabled = false,
  removeAriaLabel,
  removeTitle,
  onRemove,
  footer,
  children,
}: ErpLineItemRowShellProps) {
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
  children,
}: ErpLineItemsEditorShellProps) {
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

      <div className={cn("space-y-2.5", headerBorder && "mt-4")}>{children}</div>
    </div>
  );
}
