"use client";

import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { useCreateWarehouseRecordForm } from "./useCreateWarehouseRecordForm";

type WarehouseRecordForm = ReturnType<typeof useCreateWarehouseRecordForm>;

export function CreateWarehouseBinFields({
  form,
}: {
  form: WarehouseRecordForm;
}) {
  const { branchScope } = form;

  return (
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
  );
}
