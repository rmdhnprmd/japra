"use client";

import type {
  InventoryCostLayerDto,
  InventoryValuationMethod,
  InventoryValuationSettingsDto,
} from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import {
  ErpButton,
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";

interface CostLayersAndSettingsSectionProps {
  settings: InventoryValuationSettingsDto | null;
  layers: InventoryCostLayerDto[];
  layerStatusFilter: string;
  savingMethod: boolean;
  onChangeLayerStatus: (next: string) => void;
  onSaveDefaultMethod: (method: InventoryValuationMethod) => Promise<void>;
}

export function CostLayersAndSettingsSection({
  settings,
  layers,
  layerStatusFilter,
  savingMethod,
  onChangeLayerStatus,
  onSaveDefaultMethod,
}: CostLayersAndSettingsSectionProps) {
  const [selectedMethod, setSelectedMethod] = useState<InventoryValuationMethod>(
    settings?.default_valuation_method ?? "AVCO",
  );
  const currentDefault = settings?.default_valuation_method ?? "AVCO";

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-surface-elevated/45 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Inventory Costing Valuation Policy (PSAK 202 / L2-INV-02)
            </h2>
            <p className="mt-1 text-xs text-muted">
              Company default valuation method when a product does not specify an override.
              Active default:{" "}
              <span className="font-mono font-semibold text-ink">{currentDefault}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <ErpFormField htmlFor="tenant-default-valuation" label="Default Method" className="mb-0">
              <ErpSelect
                id="tenant-default-valuation"
                value={selectedMethod}
                noMargin
                disabled={savingMethod}
                onChange={(e) => setSelectedMethod(e.target.value as InventoryValuationMethod)}
                className="h-9 min-w-[220px]"
              >
                <option value="AVCO">AVCO (Moving Average)</option>
                <option value="FIFO">FIFO (Chronological Cost Layers)</option>
                <option value="STANDARD">STANDARD (Fixed Cost + PPV GL)</option>
              </ErpSelect>
            </ErpFormField>
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              rounded="xl"
              disabled={savingMethod}
              onClick={() => void onSaveDefaultMethod(selectedMethod)}
            >
              {savingMethod ? "Saving..." : "Save Default Policy"}
            </ErpButton>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">FIFO Cost Layers Ledger</h3>
            <p className="text-xs text-muted">
              Tracks remaining layer quantities, unit cost increments from Landed Cost, and depletion status.
            </p>
          </div>
          <ErpSelect
            aria-label="Filter cost layer status"
            value={layerStatusFilter}
            noMargin
            onChange={(e) => onChangeLayerStatus(e.target.value)}
            className="h-9 w-44"
          >
            <option value="OPEN">Open Layers Only</option>
            <option value="EXHAUSTED">Exhausted Layers</option>
            <option value="REVERSED">Reversed Layers</option>
            <option value="ALL">All Cost Layers</option>
          </ErpSelect>
        </div>

        {layers.length === 0 ? (
          <ErpStatusBox message="No FIFO cost layers found for this branch and filter." />
        ) : (
          <ErpTableShell
            minWidthClassName="min-w-[820px]"
            head={
              <tr>
                <th className="px-4 py-3">Product & SKU</th>
                <th className="px-3 py-3">Branch / Bin</th>
                <th className="px-3 py-3">Batch / Expiry</th>
                <th className="px-3 py-3 text-right">Orig Qty</th>
                <th className="px-3 py-3 text-right">Remaining</th>
                <th className="px-3 py-3 text-right">Unit Cost</th>
                <th className="px-3 py-3 text-right">Landed Cost Added</th>
                <th className="px-3 py-3 text-right">Layer Value</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            }
          >
            {layers.map((layer) => (
              <tr key={layer.id} className="hover:bg-bg/40">
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">{layer.product_name ?? "—"}</div>
                  <div className="font-mono text-[11px] text-muted">
                    {layer.sku} · {layer.source_type}
                  </div>
                </td>
                <td className="px-3 py-3 text-xs text-ink">
                  <div>{layer.branch_name ?? "—"}</div>
                  {layer.bin_code ? (
                    <div className="font-mono text-[11px] text-muted">Bin {layer.bin_code}</div>
                  ) : null}
                </td>
                <td className="px-3 py-3 text-xs text-muted">
                  {layer.batch_number ? (
                    <>
                      <div className="font-mono text-ink">{layer.batch_number}</div>
                      {layer.expiry_date ? <div>Exp {layer.expiry_date}</div> : null}
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {formatGroupedNumber(layer.qty_original)}
                </td>
                <td className="px-3 py-3 text-right font-mono font-medium tabular-nums text-ink">
                  {formatGroupedNumber(layer.qty_remaining)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                  {formatIdr(layer.unit_cost)}
                </td>
                <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                  {formatIdr(layer.landed_cost_added)}
                </td>
                <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                  {formatIdr(layer.remaining_value)}
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge
                    tone={
                      layer.status === "OPEN"
                        ? "mint"
                        : layer.status === "EXHAUSTED"
                          ? "neutral"
                          : "warning"
                    }
                  >
                    {layer.status}
                  </ErpStatusBadge>
                </td>
              </tr>
            ))}
          </ErpTableShell>
        )}
      </section>
    </div>
  );
}
