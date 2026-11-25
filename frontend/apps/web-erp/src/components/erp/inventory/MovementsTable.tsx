"use client";

import type { StockMovementDto } from "@japra/api-contract";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export function MovementsTable({ movements }: { movements: StockMovementDto[] }) {
  if (movements.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No stock movements recorded yet for the selected filters.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="px-4 py-3">Timestamp</th>
            <th className="px-4 py-3">Branch</th>
            <th className="px-4 py-3">SKU &amp; Product</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3 text-right">Qty</th>
            <th className="px-4 py-3 text-right">Unit Cost</th>
            <th className="px-4 py-3 text-right">Balance After</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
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
                <span className="rounded bg-bg px-2 py-0.5 font-mono text-[10.5px] text-ink">
                  {m.movement_type}
                </span>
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
        </tbody>
      </table>
    </div>
  );
}
