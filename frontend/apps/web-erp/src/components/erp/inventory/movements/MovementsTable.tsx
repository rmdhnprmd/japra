"use client";

import type { StockMovementDto } from "@japra/api-contract";
import Link from "next/link";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import type { StockMovementSortKey } from "@/lib/workspace/workspaceClient";
import { MovementMobileCards } from "./MovementMobileCards";

export type MovementSortKey = StockMovementSortKey;

export const MOVEMENT_SORT_DEFAULT_DIRS: Partial<Record<MovementSortKey, ErpSortDir>> = {
  occurred_at: "desc",
  branch: "asc",
  sku: "asc",
  movement_type: "asc",
  reference_type: "asc",
  qty: "desc",
  unit_cost: "desc",
  balance_after: "desc",
};

interface MovementsTableProps {
  movements: StockMovementDto[];
  isFiltered?: boolean;
  sortKey?: MovementSortKey | null;
  sortDir?: ErpSortDir;
  onToggleSort?: (column: MovementSortKey) => void;
}

export function MovementsTable({
  movements,
  isFiltered = false,
  sortKey = null,
  sortDir = "desc",
  onToggleSort,
}: MovementsTableProps) {
  const emptyMessage = isFiltered
    ? "No stock movements match the selected filters."
    : "No stock movements recorded yet.";

  if (movements.length === 0) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  const renderHeader = (
    label: string,
    column: MovementSortKey,
    align: "left" | "right" = "left",
    className?: string,
  ) =>
    onToggleSort ? (
      <ErpSortableTableHeader
        label={label}
        column={column}
        activeKey={sortKey}
        activeDir={sortDir}
        align={align}
        className={className}
        onToggle={onToggleSort}
      />
    ) : (
      <th
        className={
          align === "right"
            ? `whitespace-nowrap px-3 py-3 text-right ${className ?? ""}`
            : `whitespace-nowrap px-3 py-3 ${className ?? ""}`
        }
      >
        {label}
      </th>
    );

  return (
    <div className="space-y-3">
      <MovementMobileCards movements={movements} />

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[920px] border-collapse"
        head={
          <tr className="tracking-wider">
            {renderHeader("Timestamp", "occurred_at")}
            {renderHeader("Branch", "branch")}
            {renderHeader("SKU & Product", "sku", "left", "min-w-[220px]")}
            {renderHeader("Type", "movement_type")}
            {renderHeader("Reference", "reference_type")}
            {renderHeader("Qty", "qty", "right")}
            {renderHeader("Unit Cost", "unit_cost", "right")}
            {renderHeader("Balance After", "balance_after", "right")}
          </tr>
        }
      >
        {movements.map((m) => {
          const productHref = m.product_id ? `/inventory/products/${m.product_id}` : null;

          return (
            <tr key={m.id} className="hover:bg-surface-2/60">
              <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] tabular-nums text-muted">
                {formatDateTimeId(m.occurred_at)}
              </td>
              <td className="px-3 py-3 text-ink">{m.branch_name ?? m.branch_code ?? "—"}</td>
              <td className="px-3 py-3">
                {productHref ? (
                  <>
                    <Link
                      href={productHref}
                      className="font-mono text-[11px] font-semibold text-accent hover:underline"
                    >
                      {m.sku ?? "—"}
                    </Link>
                    <Link
                      href={productHref}
                      className="block font-medium text-ink transition hover:text-accent hover:underline"
                    >
                      {m.product_name ?? "—"}
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="font-mono text-[11px] font-semibold text-accent">
                      {m.sku ?? "—"}
                    </p>
                    <p className="font-medium text-ink">{m.product_name ?? "—"}</p>
                  </>
                )}
              </td>
              <td className="px-3 py-3">
                <ErpStatusBadge
                  shape="rounded"
                  className="border-transparent px-2 text-[10.5px] font-normal"
                >
                  {m.movement_type}
                </ErpStatusBadge>
              </td>
              <td className="px-3 py-3">
                <p className="text-[11px] font-medium text-ink">{m.reference_type}</p>
                <p className="font-mono text-[10.5px] text-muted" title={m.reference_id}>
                  {m.reference_id.slice(0, 8)}
                </p>
              </td>
              <td
                className={`whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                  m.qty >= 0 ? "text-[var(--tint-ink-mint)]" : "text-danger-ink"
                }`}
              >
                {m.qty > 0 ? `+${m.qty}` : m.qty} {m.base_uom ?? ""}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatIdr(m.unit_cost)}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                {m.balance_after}
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
