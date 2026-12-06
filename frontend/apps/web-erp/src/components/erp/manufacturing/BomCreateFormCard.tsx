"use client";

import type { ProductDto } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { createManufacturingBom } from "@/lib/workspace/client/manufacturingClient";

interface BranchOption {
  id: string;
  name: string;
}

interface BomCreateFormCardProps {
  products: ProductDto[];
  branches: BranchOption[];
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Form card for defining a finished goods Bill of Materials and primary raw material component.
 */
export function BomCreateFormCard({
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: BomCreateFormCardProps) {
  const [branchId, setBranchId] = useState(defaultBranchId || branches[0]?.id || "");
  const [bomCode, setBomCode] = useState("");
  const [name, setName] = useState("");
  const [finishedProductId, setFinishedProductId] = useState(products[0]?.id || "");
  const [outputQty, setOutputQty] = useState("1");
  const [overheadCost, setOverheadCost] = useState("0");
  const [laborCost, setLaborCost] = useState("0");
  const [componentProductId, setComponentProductId] = useState(
    products[1]?.id || products[0]?.id || "",
  );
  const [componentQty, setComponentQty] = useState("1");
  const { submitting: busy, runAction } = useErpAsyncAction(onError);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !finishedProductId || !componentProductId) {
      onError("Select branch, finished product, and at least one raw material.");
      return;
    }
    await runAction(
      () =>
        createManufacturingBom({
          branch_id: branchId,
          bom_code: bomCode,
          name,
          finished_product_id: finishedProductId,
          output_qty: Number(outputQty) || 1,
          standard_overhead_cost: Number(overheadCost) || 0,
          standard_labor_cost: Number(laborCost) || 0,
          items: [
            { component_product_id: componentProductId, qty_required: Number(componentQty) || 1 },
          ],
        }),
      {
        errorFallback: "Failed to create BOM.",
        onSuccess: async () => {
          setBomCode("");
          setName("");
          await onRefresh("Bill of Materials created.");
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      title="New Bill of Materials (BOM)"
      titleAs="h3"
      description="Define finished goods recipe, output yield, standard costing, and primary raw material component."
    >
      <form onSubmit={handleCreate} className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ErpFormField label="Branch">
            <ErpSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="BOM Code" required>
            <ErpInput
              value={bomCode}
              onChange={(e) => setBomCode(e.target.value)}
              placeholder="e.g. BOM-001"
              required
            />
          </ErpFormField>
          <ErpFormField label="Recipe Name" required>
            <ErpInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Recipe Name"
              required
            />
          </ErpFormField>
          <ErpFormField label="Finished Product">
            <ErpSelect
              value={finishedProductId}
              onChange={(e) => setFinishedProductId(e.target.value)}
            >
              <option value="">Finished Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Output Qty">
            <ErpInput
              type="number"
              step="0.01"
              min="0.01"
              value={outputQty}
              onChange={(e) => setOutputQty(e.target.value)}
              placeholder="Output Qty"
            />
          </ErpFormField>
          <div className="grid grid-cols-2 gap-2">
            <ErpFormField label="Overhead (IDR)">
              <ErpInput
                type="number"
                min="0"
                value={overheadCost}
                onChange={(e) => setOverheadCost(e.target.value)}
                placeholder="0"
              />
            </ErpFormField>
            <ErpFormField label="Labor (IDR)">
              <ErpInput
                type="number"
                min="0"
                value={laborCost}
                onChange={(e) => setLaborCost(e.target.value)}
                placeholder="0"
              />
            </ErpFormField>
          </div>
          <ErpFormField label="Primary Raw Material Component" className="sm:col-span-2">
            <ErpSelect
              value={componentProductId}
              onChange={(e) => setComponentProductId(e.target.value)}
            >
              <option value="">Primary Raw Material Component</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Qty Required">
            <ErpInput
              type="number"
              step="0.01"
              min="0.01"
              value={componentQty}
              onChange={(e) => setComponentQty(e.target.value)}
              placeholder="Qty Required"
            />
          </ErpFormField>
        </div>
        <ErpButton type="submit" variant="primary" size="md" disabled={busy}>
          Create BOM
        </ErpButton>
      </form>
    </ErpFormSectionCard>
  );
}
