"use client";

import type { ExpiryAlertRecord } from "@japra/api-contract";
import { ArrowDownUp, CalendarClock, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { type ExpirySortKey, resolveExpirySeverityTone } from "./warehouseUtils";

interface ExpiryAlertsTableProps {
  alerts: ExpiryAlertRecord[];
  isFiltered: boolean;
  canMutate: boolean;
  sortKey: ExpirySortKey | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: ExpirySortKey) => void;
  onOpenAllocation: (presetProductId?: string) => void;
}

/**
 * 90-day expiry monitoring table with severity sorting and quick FEFO pick action.
 */
export function ExpiryAlertsTable({
  alerts,
  isFiltered,
  canMutate,
  sortKey,
  sortDir,
  onToggleSort,
  onOpenAllocation,
}: ExpiryAlertsTableProps) {
  const router = useRouter();

  if (alerts.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No expiry alerts match the current filter." />;
    }

    return (
      <ErpEmptyState
        icon={CalendarClock}
        title="No batches expiring within 90 days"
        description="All active tracked lots are clear of near-term expiration. You can still run FEFO or FIFO picking on any stocked SKU."
      />
    );
  }

  const buildRowActions = (alert: ExpiryAlertRecord): ErpRowActionItem[] => {
    const items: ErpRowActionItem[] = [];
    if (canMutate) {
      items.push({
        id: "run-fefo",
        label: "Run FEFO / FIFO Pick",
        icon: ArrowDownUp,
        tone: "accent",
        onSelect: () => onOpenAllocation(alert.product_id),
      });
    }
    items.push({
      id: "view-product",
      label: "View Product",
      icon: ExternalLink,
      onSelect: () => router.push(`/inventory/products/${alert.product_id}`),
    });
    return items;
  };

  return (
    <div className="space-y-3">
      {/* Mobile cards */}
      <div className="space-y-2.5 lg:hidden">
        {alerts.map((alert) => {
          const rowActions = buildRowActions(alert);
          const daysTone =
            alert.days_remaining <= 0
              ? "text-danger-ink"
              : alert.days_remaining <= 30
                ? "text-warning-ink"
                : "text-ink";

          return (
            <article
              key={alert.id}
              className="rounded-2xl border border-line bg-surface p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-ink">{alert.batch_number}</p>
                  <Link
                    href={`/inventory/products/${alert.product_id}`}
                    className="mt-0.5 block truncate text-sm font-medium text-ink hover:text-accent hover:underline"
                  >
                    {alert.product_name}
                  </Link>
                  <p className="font-mono text-[11px] text-muted">{alert.product_sku}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <ErpStatusBadge
                    tone={resolveExpirySeverityTone(alert.severity)}
                    mono={false}
                    className="text-[10.5px]"
                  >
                    {formatEnumLabel(alert.severity)}
                  </ErpStatusBadge>
                  <ErpRowActionMenu
                    ariaLabel={`Actions for expiry alert ${alert.batch_number}`}
                    menuLabel={`Actions for ${alert.batch_number}`}
                    title="Alert actions"
                    items={rowActions}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
                <div>
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Expiry</p>
                  <p className="mt-0.5 font-mono tabular-nums text-ink">{alert.expiry_date}</p>
                </div>
                <div>
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">Days Left</p>
                  <p className={cn("mt-0.5 font-mono font-semibold tabular-nums", daysTone)}>
                    {alert.days_remaining}d
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10.5px] uppercase tracking-wider text-muted">On Hand</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                    {formatGroupedNumber(Number(alert.qty_on_hand))}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <ErpAttachedPagination className="lg:hidden" />

      {/* Desktop table */}
      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[880px] border-collapse"
        head={
          <tr className="tracking-wider">
            <ErpSortableTableHeader
              label="Severity"
              column="severity"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Batch #"
              column="batch_number"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Product"
              column="product"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <th className="whitespace-nowrap px-3 py-3 text-left">Branch / Bin</th>
            <ErpSortableTableHeader
              label="Expiry Date"
              column="expiry_date"
              activeKey={sortKey}
              activeDir={sortDir}
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="Days Left"
              column="days_remaining"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <ErpSortableTableHeader
              label="On Hand"
              column="qty_on_hand"
              activeKey={sortKey}
              activeDir={sortDir}
              align="right"
              onToggle={onToggleSort}
            />
            <th className="w-[72px] whitespace-nowrap px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {alerts.map((alert) => {
          const rowActions = buildRowActions(alert);
          const daysTone =
            alert.days_remaining <= 0
              ? "text-danger-ink"
              : alert.days_remaining <= 30
                ? "text-warning-ink"
                : "text-ink";

          return (
            <tr key={alert.id} className="transition-colors hover:bg-surface-2/60">
              <td className="whitespace-nowrap px-3 py-3">
                <ErpStatusBadge
                  tone={resolveExpirySeverityTone(alert.severity)}
                  mono={false}
                  className="text-[10.5px]"
                >
                  {formatEnumLabel(alert.severity)}
                </ErpStatusBadge>
              </td>

              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold text-ink">
                {alert.batch_number}
              </td>

              <td className="px-3 py-3">
                <Link
                  href={`/inventory/products/${alert.product_id}`}
                  className="font-mono text-[11px] font-semibold text-accent hover:underline"
                >
                  {alert.product_sku}
                </Link>
                <Link
                  href={`/inventory/products/${alert.product_id}`}
                  className="block max-w-[220px] truncate font-medium text-ink transition-colors hover:text-accent hover:underline"
                  title={alert.product_name}
                >
                  {alert.product_name}
                </Link>
              </td>

              <td className="px-3 py-3 text-xs text-muted">
                <p className="text-ink">{alert.branch_name}</p>
                <p className="font-mono text-[11px] text-muted">
                  {alert.bin_code ?? "Unassigned"}
                </p>
              </td>

              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs tabular-nums text-ink">
                {alert.expiry_date}
              </td>

              <td
                className={cn(
                  "whitespace-nowrap px-3 py-3 text-right font-mono font-semibold tabular-nums",
                  daysTone,
                )}
              >
                {alert.days_remaining}d
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(Number(alert.qty_on_hand))}
              </td>

              <td className="whitespace-nowrap px-3 py-3 text-right">
                <ErpRowActionMenu
                  ariaLabel={`Actions for expiry alert ${alert.batch_number}`}
                  menuLabel={`Actions for ${alert.batch_number}`}
                  title="Alert actions"
                  items={rowActions}
                />
              </td>
            </tr>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
