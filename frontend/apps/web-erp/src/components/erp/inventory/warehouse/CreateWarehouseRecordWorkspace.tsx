"use client";

import {
  ErpSplitCreateShell,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSegmentedControl } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { InventorySubNav } from "../InventorySubNav";
import {
  CreateWarehouseBatchFields,
  CreateWarehouseBinFields,
} from "./CreateWarehouseRecordFields";
import { WarehouseCreateDossierRail } from "./WarehouseCreateDossierRail";
import { useCreateWarehouseRecordForm } from "./useCreateWarehouseRecordForm";
import type { WarehouseCreateMode } from "./warehouseUtils";

const CREATE_MODE_OPTIONS: ReadonlyArray<{
  value: WarehouseCreateMode;
  label: string;
}> = [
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
      backHref={
        isBatch
          ? "/inventory/warehouse?tab=batches"
          : "/inventory/warehouse?tab=bins"
      }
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
            <CreateWarehouseBatchFields form={form} />
          ) : (
            <CreateWarehouseBinFields form={form} />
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
