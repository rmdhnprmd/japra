"use client";

import type { ExpiryAlertRecord, ProductDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { FefoAllocationPanel } from "./FefoAllocationPanel";

interface ExpiryAlertsTabProps {
  alerts: ExpiryAlertRecord[];
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function ExpiryAlertsTab({
  alerts,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: ExpiryAlertsTabProps) {
  return (
    <div className="space-y-6">
      <FefoAllocationPanel
        products={products}
        branches={branches}
        defaultBranchId={defaultBranchId}
        onRefresh={onRefresh}
        onError={onError}
      />

      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Expiry Alerts (Next 90 Days &amp; Expired)
          </h2>
          <p className="text-xs text-muted">
            Batches approaching expiration or already past their expiry date.
          </p>
        </div>

        <ErpTableShell
          head={
            <tr>
              <th className="px-4 py-3 text-left">Severity</th>
              <th className="px-4 py-3 text-left">Batch #</th>
              <th className="px-4 py-3 text-left">Product</th>
              <th className="px-4 py-3 text-left">Branch / Bin</th>
              <th className="px-4 py-3 text-left">Expiry Date</th>
              <th className="px-4 py-3 text-right">Days Left</th>
              <th className="px-4 py-3 text-right">Qty On Hand</th>
            </tr>
          }
        >
          {alerts.length === 0 ? (
            <ErpTableEmptyRow colSpan={7} message="No batches expiring within 90 days." />
          ) : (
            alerts.map((alert) => (
              <tr key={alert.id} className="hover:bg-surface-2/60">
                <td className="px-4 py-3">
                  <ErpStatusBadge
                    tone={resolveErpStatusTone(alert.severity, {
                      CRITICAL_30D: "warning",
                      WARNING: "sky",
                    })}
                  >
                    {formatEnumLabel(alert.severity)}
                  </ErpStatusBadge>
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                  {alert.batch_number}
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">{alert.product_name}</div>
                  <div className="font-mono text-xs text-muted">{alert.product_sku}</div>
                </td>
                <td className="px-4 py-3 text-xs text-muted">
                  {alert.branch_name} / {alert.bin_code ?? "Unassigned"}
                </td>
                <td className="px-4 py-3 font-mono text-xs tabular-nums text-ink">
                  {alert.expiry_date}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {alert.days_remaining}d
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(Number(alert.qty_on_hand))}
                </td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </div>
    </div>
  );
}
