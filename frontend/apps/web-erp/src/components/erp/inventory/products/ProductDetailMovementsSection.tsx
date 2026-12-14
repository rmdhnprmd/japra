"use client";

import type { PaginationMetaDto, StockMovementDto } from "@japra/api-contract";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTablePagination } from "@/components/erp/shared/ui/ErpTablePagination";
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
    <section className="py-7 first:pt-0 last:pb-0">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight text-ink">
          Recent Stock Movements
        </h3>
        <Link
          href="/inventory/movements"
          className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:underline"
        >
          <span>View all movements</span>
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>

      {loading && movements.length === 0 ? (
        <div className="space-y-2.5" aria-busy="true">
          <div className="h-9 animate-pulse rounded-lg bg-surface-2" />
          <div className="h-9 animate-pulse rounded-lg bg-surface-2" />
          <div className="h-9 animate-pulse rounded-lg bg-surface-2" />
        </div>
      ) : movements.length === 0 ? (
        <p className="rounded-xl border border-line/80 bg-bg/40 px-4 py-3 text-xs text-muted">
          No stock movements recorded yet for this product.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line">
          <div
            className={`overflow-x-auto transition-opacity ${
              loading ? "opacity-60" : ""
            }`}
            aria-busy={loading}
          >
            <table className="w-full min-w-[640px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-left text-[11px] font-medium text-muted">
                  <th className="px-3.5 py-2.5">Timestamp</th>
                  <th className="px-3 py-2.5">Branch</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Reference</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Unit Cost</th>
                  <th className="px-3.5 py-2.5 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80 bg-surface">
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
              </tbody>
            </table>
          </div>
          <ErpTablePagination
            variant="embedded"
            pagination={pagination}
            onPageChange={onPageChange}
            onPerPageChange={onPerPageChange}
            perPageOptions={[10, 20, 50]}
            itemLabel="movements"
            disabled={loading}
          />
        </div>
      )}
    </section>
  );
}
