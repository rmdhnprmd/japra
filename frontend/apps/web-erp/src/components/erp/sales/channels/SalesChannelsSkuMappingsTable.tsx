"use client";

import type { ChannelSkuMappingRecord } from "@japra/api-contract";
import { Pencil, Plus } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { CHANNEL_PROVIDER_LABEL } from "./salesChannelsHelpers";

interface SalesChannelsSkuMappingsTableProps {
  mappings: ChannelSkuMappingRecord[];
  canManage: boolean;
  hasConnections: boolean;
  onAddMapping: () => void;
  onEditMapping: (mapping: ChannelSkuMappingRecord) => void;
}

export function SalesChannelsSkuMappingsTable({
  mappings,
  canManage,
  hasConnections,
  onAddMapping,
  onEditMapping,
}: SalesChannelsSkuMappingsTableProps) {
  return (
    <section aria-labelledby="sales-channels-sku-mappings-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="sales-channels-sku-mappings-heading"
            className="text-sm font-semibold text-ink"
          >
            SKU Mappings
          </h2>
          <span className="font-mono text-[11px] text-muted tabular-nums">
            {mappings.length} {mappings.length === 1 ? "mapping" : "mappings"}
          </span>
        </div>

        {canManage ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="xs"
            rounded="lg"
            disabled={!hasConnections}
            className="gap-1"
            onClick={onAddMapping}
            title={
              hasConnections
                ? "Map an external marketplace SKU to an internal ERP product"
                : "Connect a marketplace store first"
            }
          >
            <Plus className="size-3.5" aria-hidden />
            <span>Map SKU</span>
          </ErpButton>
        ) : null}
      </div>

      <ErpTableShell
        minWidthClassName="min-w-[680px]"
        pagination={null}
        head={
          <tr>
            <th className="px-4 py-2.5">Provider</th>
            <th className="px-4 py-2.5">Shop ID</th>
            <th className="px-4 py-2.5">External SKU</th>
            <th className="px-4 py-2.5">Variant</th>
            <th className="px-4 py-2.5">Internal Product</th>
            {canManage ? <th className="px-4 py-2.5 text-right">Action</th> : null}
          </tr>
        }
      >
        {mappings.length === 0 ? (
          <ErpTableEmptyRow
            colSpan={canManage ? 6 : 5}
            message="No SKU mappings configured yet. Map external marketplace SKUs to ERP products to prevent unmapped holds."
          />
        ) : (
          mappings.map((mapping) => (
            <tr key={mapping.id} className="hover:bg-surface-2/50">
              <td className="px-4 py-3 font-medium text-ink">
                {CHANNEL_PROVIDER_LABEL[mapping.provider] ?? mapping.provider}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted">
                {mapping.external_shop_id}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-ink">
                {mapping.external_sku_id}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted">
                {mapping.external_variant_id ?? "—"}
              </td>
              <td className="px-4 py-3">
                <div className="font-medium text-ink">{mapping.product_name}</div>
                <div className="font-mono text-[11px] text-muted">{mapping.product_sku}</div>
              </td>
              {canManage ? (
                <td className="px-4 py-3 text-right">
                  <ErpButton
                    variant="secondary"
                    size="xs"
                    className="gap-1"
                    onClick={() => onEditMapping(mapping)}
                  >
                    <Pencil className="size-3" aria-hidden />
                    <span>Remap</span>
                  </ErpButton>
                </td>
              ) : null}
            </tr>
          ))
        )}
      </ErpTableShell>
    </section>
  );
}
