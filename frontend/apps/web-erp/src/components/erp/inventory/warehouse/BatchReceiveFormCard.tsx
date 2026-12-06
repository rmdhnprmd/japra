"use client";

import type { ProductDto, WarehouseBinRecord } from "@japra/api-contract";
import { PackagePlus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { receiveInventoryBatch } from "@/lib/workspace/client/warehouseAdvancedClient";

interface BatchReceiveFormCardProps {
  bins: WarehouseBinRecord[];
  products: ProductDto[];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Form card for receiving incoming inventory batches with bin placement, expiry, and unit cost.
 */
export function BatchReceiveFormCard({
  bins,
  products,
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: BatchReceiveFormCardProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [productId, setProductId] = useState("");
  const [binId, setBinId] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [qty, setQty] = useState("10");
  const [unitCost, setUnitCost] = useState("0");
  const { submitting: saving, runAction } = useErpAsyncAction(onError);

  const branchBins = bins.filter((b) => b.is_active && (!branchId || b.branch_id === branchId));

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !productId || !batchNumber.trim()) return;
    await runAction(
      () =>
        receiveInventoryBatch({
          branch_id: branchId,
          product_id: productId,
          bin_id: binId || undefined,
          batch_number: batchNumber.trim().toUpperCase(),
          expiry_date: expiryDate || undefined,
          qty: Number(qty),
          unit_cost: Number(unitCost) || 0,
        }),
      {
        errorFallback: "Failed to receive batch.",
        onSuccess: async () => {
          setBatchNumber("");
          setExpiryDate("");
          setQty("10");
          await onRefresh("Batch received into warehouse stock.");
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={PackagePlus}
      title="Receive Lot / Batch"
      description="Record incoming inventory batches with optional bin assignment, expiry date, and unit cost."
      className="space-y-4"
    >
      <form onSubmit={handleReceive} className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <ErpFormField htmlFor="wh-batch-branch" label="Branch" size="compact" required>
          <ErpSelect
            id="wh-batch-branch"
            name="branch_id"
            sizeVariant="compact"
            required
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-product" label="Product" size="compact" required>
          <ErpSelect
            id="wh-batch-product"
            name="product_id"
            sizeVariant="compact"
            required
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">Select product...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-bin" label="Bin Location" size="compact">
          <ErpSelect
            id="wh-batch-bin"
            name="bin_id"
            sizeVariant="compact"
            value={binId}
            onChange={(e) => setBinId(e.target.value)}
          >
            <option value="">Unassigned bin</option>
            {branchBins.map((bin) => (
              <option key={bin.id} value={bin.id}>
                {bin.bin_code} — {bin.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-number" label="Batch / Lot #" size="compact" required>
          <ErpInput
            id="wh-batch-number"
            name="batch_number"
            sizeVariant="compact"
            mono
            required
            placeholder="LOT-2612"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-expiry" label="Expiry Date" size="compact">
          <ErpInput
            id="wh-batch-expiry"
            name="expiry_date"
            type="date"
            sizeVariant="compact"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-qty" label="Quantity" size="compact" required>
          <ErpInput
            id="wh-batch-qty"
            name="qty"
            type="number"
            step="0.01"
            min="0.01"
            sizeVariant="compact"
            mono
            required
            placeholder="10"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-batch-cost" label="Unit Cost (IDR)" size="compact">
          <ErpInput
            id="wh-batch-cost"
            name="unit_cost"
            type="number"
            step="100"
            min="0"
            sizeVariant="compact"
            mono
            placeholder="0"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </ErpFormField>

        <div className="flex items-end">
          <ErpButton type="submit" size="sm" disabled={saving} className="w-full">
            {saving ? "Receiving..." : "Receive Batch"}
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
