"use client";

import type { StockMovementDto } from "@japra/api-contract";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface MovementMobileCardsProps {
  movements: StockMovementDto[];
}

/** Responsive stacked card list for stock ledger movements below the `lg` breakpoint. */
export function MovementMobileCards({ movements }: MovementMobileCardsProps) {
  return (
    <div className="space-y-3 lg:hidden">
      {movements.map((m) => {
        const branchLabel = m.branch_name ?? m.branch_code ?? "—";
        const refShort = m.reference_id ? m.reference_id.slice(0, 8) : "—";
        const metaParts = [
          formatDateTimeId(m.occurred_at),
          branchLabel,
          `${m.reference_type} (${refShort})`,
        ];

        return (
          <ErpDocumentCard
            key={m.id}
            documentNumber={m.sku ?? "—"}
            badges={
              <ErpStatusBadge
                shape="rounded"
                className="border-transparent px-2 text-[10.5px] font-normal"
              >
                {m.movement_type}
              </ErpStatusBadge>
            }
            subtitle={<p className="truncate font-medium text-ink">{m.product_name ?? "—"}</p>}
            meta={metaParts.join(" · ")}
            totalAmount={
              <span
                className={
                  m.qty >= 0 ? "text-[var(--tint-ink-mint)]" : "text-danger-ink"
                }
              >
                {m.qty > 0 ? `+${m.qty}` : m.qty} {m.base_uom ?? ""}
              </span>
            }
            breakdown={`Unit Cost ${formatIdr(m.unit_cost)}`}
            summarySlot={
              <span className="font-mono text-[11px] text-ink">
                Balance After: <span className="font-semibold">{m.balance_after}</span>
                {m.base_uom ? ` ${m.base_uom}` : ""}
              </span>
            }
            detailHref={m.product_id ? `/inventory/products/${m.product_id}` : undefined}
            detailLabel="Product"
          />
        );
      })}
      <ErpAttachedPagination />
    </div>
  );
}
