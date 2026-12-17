"use client";

import type { PaginationMetaDto, StockMovementDto } from "@japra/api-contract";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpSkeletonRows } from "@/components/erp/shared/ui/ErpSkeleton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

/**
 * Compact stock movement ledger (kartu stok) scoped to the inspected product.
 */
export function ProductDetailMovementsSection({
  movements,
  loading,
  pagination,
  onPageChange,
  onPerPageChange,
}: {
  movements: StockMovementDto[];
  loading: boolean;
  pagination: PaginationMetaDto | null;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}) {
  return (
    <section aria-labelledby="product-movements-heading" className="py-7 first:pt-0 last:pb-0">
      <ErpSectionHeader
        id="product-movements-heading"
        title="Recent Stock Movements"
        className="mb-4"
        actions={
          <Link
            href="/inventory/movements"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:underline"
          >
            <span>View all movements</span>
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        }
      />

      {loading && movements.length === 0 ? (
        <ErpSkeletonRows count={3} ariaLabel="Loading stock movements" />
      ) : movements.length === 0 ? (
        <ErpCallout tone="neutral" size="sm">
          No stock movements recorded yet for this product.
        </ErpCallout>
      ) : (
        <ErpTableShell
          scrollable={false}
          className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}
          minWidthClassName="min-w-[640px] border-collapse"
          bodyClassName="divide-y divide-line/80 bg-surface"
          pagination={{
            pagination,
            onPageChange,
            onPerPageChange,
            perPageOptions: [10, 20, 50],
            itemLabel: "movements",
            disabled: loading,
          }}
          head={
            <tr>
              <th className="px-3.5 py-2.5">Timestamp</th>
              <th className="px-3 py-2.5">Branch</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Reference</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Unit Cost</th>
              <th className="px-3.5 py-2.5 text-right">Balance After</th>
            </tr>
          }
        >
          {movements.map((m) => (
            <tr key={m.id} className="hover:bg-surface-2/40">
              <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-muted">
                {formatDateTimeId(m.occurred_at)}
              </td>
              <td className="px-3 py-2.5 text-ink">
                {m.branch_name ?? m.branch_code ?? "—"}
              </td>
              <td className="px-3 py-2.5">
                <ErpStatusBadge
                  shape="rounded"
                  className="border-transparent px-2 text-[10.5px] font-normal"
                >
                  {m.movement_type}
                </ErpStatusBadge>
              </td>
              <td className="px-3 py-2.5">
                <p className="text-[11px] font-medium text-ink">
                  {m.reference_type}
                </p>
                <p
                  className="font-mono text-[10.5px] text-muted"
                  title={m.reference_id}
                >
                  {m.reference_id.slice(0, 8)}
                </p>
              </td>
              <td
                className={`whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                  m.qty >= 0
                    ? "text-[var(--tint-ink-mint)]"
                    : "text-danger-ink"
                }`}
              >
                {m.qty > 0 ? `+${m.qty}` : m.qty} {m.base_uom ?? ""}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(m.unit_cost)}
              </td>
              <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-mono tabular-nums text-ink">
                {m.balance_after}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      )}
    </section>
  );
}
