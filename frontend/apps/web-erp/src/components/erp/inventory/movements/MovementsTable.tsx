"use client";

import type { StockMovementDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export function MovementsTable({ movements }: { movements: StockMovementDto[] }) {
  return (
    <ErpTableShell
      isEmpty={movements.length === 0}
      emptyMessage="No stock movements recorded yet for the selected filters."
      head={
        <tr>
          <th className="px-4 py-3">Timestamp</th>
          <th className="px-4 py-3">Branch</th>
          <th className="px-4 py-3">SKU &amp; Product</th>
          <th className="px-4 py-3">Type</th>
          <th className="px-4 py-3">Reference</th>
          <th className="px-4 py-3 text-right">Qty</th>
          <th className="px-4 py-3 text-right">Unit Cost</th>
          <th className="px-4 py-3 text-right">Balance After</th>
        </tr>
      }
    >
      {movements.map((m) => (
        <tr key={m.id} className="hover:bg-surface-2/40">
          <td className="px-4 py-3 font-mono text-[11px] text-muted">
            {formatDateTimeId(m.occurred_at)}
          </td>
          <td className="px-4 py-3 text-ink">{m.branch_name ?? m.branch_code ?? "—"}</td>
          <td className="px-4 py-3">
            <p className="font-mono text-[11px] font-semibold text-accent">{m.sku ?? "—"}</p>
            <p className="text-ink">{m.product_name ?? "—"}</p>
          </td>
          <td className="px-4 py-3">
            <ErpStatusBadge shape="rounded" className="border-transparent px-2 text-[10.5px] font-normal">
              {m.movement_type}
            </ErpStatusBadge>
          </td>
          <td className="px-4 py-3">
            <p className="text-[11px] font-medium text-ink">{m.reference_type}</p>
            <p className="font-mono text-[10.5px] text-muted" title={m.reference_id}>
              {m.reference_id.slice(0, 8)}
            </p>
          </td>
          <td
            className={`px-4 py-3 text-right font-mono font-semibold ${
              m.qty >= 0 ? "text-[var(--tint-ink-mint)]" : "text-danger-ink"
            }`}
          >
            {m.qty > 0 ? `+${m.qty}` : m.qty} {m.base_uom ?? ""}
          </td>
          <td className="px-4 py-3 text-right font-mono text-ink">{formatIdr(m.unit_cost)}</td>
          <td className="px-4 py-3 text-right font-mono text-ink">{m.balance_after}</td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
