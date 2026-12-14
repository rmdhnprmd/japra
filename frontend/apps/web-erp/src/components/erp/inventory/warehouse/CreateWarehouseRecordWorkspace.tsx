"use client";

import type { BatchSourceType } from "@japra/api-contract";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import { WarehouseCreateDossierRail } from "./WarehouseCreateDossierRail";
import { useCreateWarehouseRecordForm } from "./useCreateWarehouseRecordForm";
import { BATCH_SOURCE_OPTIONS, type WarehouseCreateMode } from "./warehouseUtils";

const CREATE_MODE_OPTIONS: ReadonlyArray<{ value: WarehouseCreateMode; label: string }> = [
  { value: "batch", label: "Receive Lot / Batch" },
  { value: "bin", label: "Create Bin / Rack" },
];

function CreateWarehouseRecordWorkspaceContent() {
  const form = useCreateWarehouseRecordForm();
  const { branchScope, mode } = form;
  const isBatch = mode === "batch";

  return (
    <ErpSplitCreateShell
      title={isBatch ? "Receive Lot / Batch" : "Create Bin / Rack Location"}
      description={
        isBatch
          ? "Record incoming inventory batches with optional bin placement, expiry tracking, and unit valuation."
          : "Define warehouse zones, aisles, racks, levels, and optional capacity limits for structured putaway."
      }
      backHref={isBatch ? "/inventory/warehouse?tab=batches" : "/inventory/warehouse?tab=bins"}
      backLabel="Back to Warehouse"
      subNav={<InventorySubNav />}
      feedback={form.feedback}
      loadingMaster={form.loadingMaster}
      loadingMessage="Loading branch bins and SKU catalog..."
      onSubmit={form.handleSubmit}
      formCanvas={
        <ErpSplitFormCanvas>
          <ErpSplitFormSection
            title="Record Type"
            description="Choose whether to receive stock into a tracked lot or register a new warehouse bin."
          >
            <div className="max-w-md">
              <ErpSegmentedControl<WarehouseCreateMode>
                ariaLabel="Warehouse create record type"
                options={CREATE_MODE_OPTIONS}
                value={mode}
                onChange={form.handleModeChange}
                disabled={form.submitting}
              />
            </div>
          </ErpSplitFormSection>

          {isBatch ? (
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
          ) : (
            <>
              <ErpSplitFormSection
                title="Bin Identity"
                description="Assign branch, unique bin code, and human-readable location title."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <ErpBranchScopeField
                    id="create-wh-bin-branch"
                    label="Target Branch"
                    variant="sheet"
                    isAllBranchesScope={branchScope.isAllBranchesScope}
                    effectiveBranchId={branchScope.effectiveBranchId}
                    effectiveBranch={branchScope.effectiveBranch}
                    activeBranches={branchScope.activeBranches}
                    onChange={form.handleBranchChange}
                    className="sm:col-span-2"
                  />

                  <ErpFormField htmlFor="create-wh-bin-code" label="Bin Code" required>
                    <ErpInput
                      id="create-wh-bin-code"
                      name="bin_code"
                      mono
                      noMargin
                      required
                      disabled={form.submitting}
                      placeholder="A1-R2-L1"
                      value={form.binCode}
                      onChange={(e) => form.setBinCode(e.target.value)}
                      className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
                    />
                  </ErpFormField>

                  <ErpFormField htmlFor="create-wh-bin-name" label="Location Name" required>
                    <ErpInput
                      id="create-wh-bin-name"
                      name="name"
                      noMargin
                      required
                      disabled={form.submitting}
                      placeholder="Cold Storage Rack 2"
                      value={form.binName}
                      onChange={(e) => form.setBinName(e.target.value)}
                      className={ERP_SPLIT_INPUT_CLASS}
                    />
                  </ErpFormField>
                </div>
              </ErpSplitFormSection>

              <ErpSplitFormSection
                title="Warehouse Coordinates &amp; Capacity"
                description="Optional physical mapping and maximum unit threshold for putaway alerts."
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <ErpFormField htmlFor="create-wh-bin-zone" label="Zone">
                    <ErpInput
                      id="create-wh-bin-zone"
                      name="zone"
                      mono
                      noMargin
                      disabled={form.submitting}
                      placeholder="COLD, DRY, HAZMAT"
                      value={form.zone}
                      onChange={(e) => form.setZone(e.target.value)}
                      className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
                    />
                  </ErpFormField>

                  <ErpFormField htmlFor="create-wh-bin-aisle" label="Aisle">
                    <ErpInput
                      id="create-wh-bin-aisle"
                      name="aisle"
                      mono
                      noMargin
                      disabled={form.submitting}
                      placeholder="A1"
                      value={form.aisle}
                      onChange={(e) => form.setAisle(e.target.value)}
                      className={ERP_SPLIT_INPUT_CLASS}
                    />
                  </ErpFormField>

                  <ErpFormField htmlFor="create-wh-bin-rack" label="Rack">
                    <ErpInput
                      id="create-wh-bin-rack"
                      name="rack"
                      mono
                      noMargin
                      disabled={form.submitting}
                      placeholder="R2"
                      value={form.rack}
                      onChange={(e) => form.setRack(e.target.value)}
                      className={ERP_SPLIT_INPUT_CLASS}
                    />
                  </ErpFormField>

                  <ErpFormField htmlFor="create-wh-bin-level" label="Level">
                    <ErpInput
                      id="create-wh-bin-level"
                      name="level"
                      mono
                      noMargin
                      disabled={form.submitting}
                      placeholder="L1"
                      value={form.level}
                      onChange={(e) => form.setLevel(e.target.value)}
                      className={ERP_SPLIT_INPUT_CLASS}
                    />
                  </ErpFormField>

                  <ErpFormField
                    htmlFor="create-wh-bin-capacity"
                    label="Capacity (Units)"
                    className="sm:col-span-2"
                  >
                    <ErpInput
                      id="create-wh-bin-capacity"
                      name="capacity_qty"
                      type="number"
                      min="0"
                      mono
                      noMargin
                      disabled={form.submitting}
                      placeholder="Leave blank for unlimited capacity"
                      value={form.capacityQty}
                      onChange={(e) => form.setCapacityQty(e.target.value)}
                      className={ERP_SPLIT_INPUT_CLASS}
                    />
                  </ErpFormField>
                </div>
              </ErpSplitFormSection>
            </>
          )}
        </ErpSplitFormCanvas>
      }
      dossierRail={
        <WarehouseCreateDossierRail
          mode={mode}
          effectiveBranchId={branchScope.effectiveBranchId}
          branchName={branchScope.effectiveBranch?.name ?? ""}
          selectedProduct={form.selectedProduct}
          selectedBin={form.selectedBin}
          batchNumber={form.batchNumber}
          sourceType={form.sourceType}
          qty={form.qty}
          unitCost={form.unitCost}
          manufacturedDate={form.manufacturedDate}
          expiryDate={form.expiryDate}
          binCode={form.binCode}
          binName={form.binName}
          zone={form.zone}
          formattedCoordinates={form.formattedCoordinates}
          capacityQty={form.capacityQty}
          submitting={form.submitting}
        />
      }
    />
  );
}

export function CreateWarehouseRecordWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading warehouse create form...">
      <CreateWarehouseRecordWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
