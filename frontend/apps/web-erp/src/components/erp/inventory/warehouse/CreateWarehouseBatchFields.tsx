"use client";

import type { BatchSourceType } from "@japra/api-contract";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { useCreateWarehouseRecordForm } from "./useCreateWarehouseRecordForm";
import { BATCH_SOURCE_OPTIONS } from "./warehouseUtils";

type WarehouseRecordForm = ReturnType<typeof useCreateWarehouseRecordForm>;

export function CreateWarehouseBatchFields({
  form,
}: {
  form: WarehouseRecordForm;
}) {
  const { branchScope } = form;

  return (
    <>
      <ErpSplitFormSection
        title="Batch &amp; Stock Placement"
        description="Assign branch, SKU, bin location, and lot identifier."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ErpBranchScopeField
            id="create-wh-batch-branch"
            label="Target Branch"
            variant="sheet"
            isAllBranchesScope={branchScope.isAllBranchesScope}
            effectiveBranchId={branchScope.effectiveBranchId}
            effectiveBranch={branchScope.effectiveBranch}
            activeBranches={branchScope.activeBranches}
            onChange={form.handleBranchChange}
          />

          <ErpFormField htmlFor="create-wh-batch-product" label="Product" required>
            <ErpSelect
              id="create-wh-batch-product"
              name="product_id"
              noMargin
              required
              disabled={form.submitting}
              value={form.productId}
              onChange={(e) => form.setProductId(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Select product...</option>
              {form.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="create-wh-batch-number" label="Batch / Lot #" required>
            <ErpInput
              id="create-wh-batch-number"
              name="batch_number"
              mono
              noMargin
              required
              disabled={form.submitting}
              placeholder="LOT-2612"
              value={form.batchNumber}
              onChange={(e) => form.setBatchNumber(e.target.value)}
              className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
            />
          </ErpFormField>

          <ErpFormField htmlFor="create-wh-batch-bin" label="Bin Location">
            <ErpSelect
              id="create-wh-batch-bin"
              name="bin_id"
              noMargin
              disabled={form.submitting}
              value={form.binId}
              onChange={(e) => form.setBinId(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="">Unassigned bin</option>
              {form.branchBins.map((bin) => (
                <option key={bin.id} value={bin.id}>
                  {bin.bin_code} — {bin.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            htmlFor="create-wh-batch-source"
            label="Receipt Source"
            className="sm:col-span-2"
          >
            <ErpSelect
              id="create-wh-batch-source"
              name="source_type"
              noMargin
              disabled={form.submitting}
              value={form.sourceType}
              onChange={(e) => form.setSourceType(e.target.value as BatchSourceType)}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              {BATCH_SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
      </ErpSplitFormSection>

      <ErpSplitFormSection
        title="Quantity, Cost &amp; Shelf Life"
        description="Specify opening units, per-unit valuation, and manufacturing or expiry dates."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ErpFormField htmlFor="create-wh-batch-qty" label="Quantity" required>
            <ErpInput
              id="create-wh-batch-qty"
              name="qty"
              type="number"
              step="0.01"
              min="0.01"
              mono
              noMargin
              required
              disabled={form.submitting}
              placeholder="10"
              value={form.qty}
              onChange={(e) => form.setQty(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField htmlFor="create-wh-batch-cost" label="Unit Cost (IDR)">
            <ErpInput
              id="create-wh-batch-cost"
              name="unit_cost"
              type="number"
              step="100"
              min="0"
              mono
              noMargin
              disabled={form.submitting}
              placeholder="0"
              value={form.unitCost}
              onChange={(e) => form.setUnitCost(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField htmlFor="create-wh-batch-mfg" label="Manufactured Date">
            <ErpInput
              id="create-wh-batch-mfg"
              name="manufactured_date"
              type="date"
              noMargin
              disabled={form.submitting}
              value={form.manufacturedDate}
              onChange={(e) => form.setManufacturedDate(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField htmlFor="create-wh-batch-expiry" label="Expiry Date">
            <ErpInput
              id="create-wh-batch-expiry"
              name="expiry_date"
              type="date"
              noMargin
              disabled={form.submitting}
              value={form.expiryDate}
              onChange={(e) => form.setExpiryDate(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>
      </ErpSplitFormSection>

      <ErpSplitNotesSection
        id="create-wh-batch-notes"
        title="Receipt Notes"
        description="Optional supplier lot reference, temperature check, or quarantine instructions."
        label="Handling &amp; Inspection Notes"
        maxLength={500}
        rows={3}
        placeholder="e.g., Received with supplier COA certificate #2026-88."
        value={form.notes}
        onChange={form.setNotes}
        disabled={form.submitting}
      />
    </>
  );
}
