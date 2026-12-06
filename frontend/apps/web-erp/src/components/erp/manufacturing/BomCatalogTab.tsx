"use client";

import type { ManufacturingBomRecord, ProductDto } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { updateManufacturingBom } from "@/lib/workspace/client/manufacturingClient";
import { formatEnumLabel, formatGroupedNumber } from "@/lib/workspace/formatters";
import { BomCreateFormCard } from "./BomCreateFormCard";

interface BranchOption {
  id: string;
  name: string;
}

interface Props {
  boms: ManufacturingBomRecord[];
  products: ProductDto[];
  branches: BranchOption[];
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function BomCatalogTab({
  boms,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: Props) {
  const { submitting: busy, runAction } = useErpAsyncAction(onError);

  const toggleArchive = async (bom: ManufacturingBomRecord) => {
    const nextStatus = bom.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
    await runAction(() => updateManufacturingBom(bom.id, { status: nextStatus }), {
      errorFallback: "Failed to update BOM status.",
      onSuccess: () => onRefresh(`BOM ${bom.bom_code} set to ${nextStatus}.`),
    });
  };

  return (
    <div className="space-y-6">
      <BomCreateFormCard
        products={products}
        branches={branches}
        defaultBranchId={defaultBranchId}
        onRefresh={onRefresh}
        onError={onError}
      />

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-3 text-left">BOM Code</th>
            <th className="px-4 py-3 text-left">Finished Product</th>
            <th className="px-4 py-3 text-left">Components</th>
            <th className="px-4 py-3 text-left">Status</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        }
      >
        {boms.length === 0 ? (
          <ErpTableEmptyRow colSpan={5} message="No Bills of Materials yet." />
        ) : (
          boms.map((bom) => (
            <tr key={bom.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-3 font-semibold text-ink">
                <span className="font-mono">{bom.bom_code}</span>{" "}
                <span className="font-mono text-muted">v{bom.version}</span>
                <div className="font-normal text-muted">{bom.name}</div>
              </td>
              <td className="px-4 py-3 text-ink">
                <span className="font-mono text-muted">{bom.finished_product_sku}</span> —{" "}
                {bom.finished_product_name}
                <div className="text-muted">Yield: {formatGroupedNumber(bom.output_qty)}</div>
              </td>
              <td className="px-4 py-3 text-ink">
                {bom.items.map((it) => (
                  <div key={it.id} className="font-mono tabular-nums">
                    {it.component_sku} × {formatGroupedNumber(it.qty_required)}
                  </div>
                ))}
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge tone={resolveErpStatusTone(bom.status)}>
                  {formatEnumLabel(bom.status)}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-3 text-right">
                <ErpButton
                  variant="secondary"
                  size="xs"
                  disabled={busy}
                  onClick={() => void toggleArchive(bom)}
                >
                  {bom.status === "ACTIVE" ? "Archive" : "Activate"}
                </ErpButton>
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
