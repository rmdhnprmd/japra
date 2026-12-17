"use client";

import type {
  AssetDepreciationMethod,
  AssetsOverviewResponse,
  FiscalDepreciationGroup,
  FiscalDepreciationMethod,
} from "@japra/api-contract";
import { useState } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { createFixedAsset } from "@/lib/workspace/client/assetsClient";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  ASSET_CATEGORIES,
  COMMERCIAL_DEPRECIATION_METHODS,
  FISCAL_GROUPS_OPTIONS,
  FISCAL_METHODS_OPTIONS,
  FUNDING_COA_OPTIONS,
} from "./assetStatusMeta";

interface RegisterAssetModalProps {
  open: boolean;
  onClose: () => void;
  lookups: AssetsOverviewResponse["lookups"];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  showBranchSelect: boolean;
  onCreated: (assetId: string, code: string) => Promise<void>;
}

export function RegisterAssetModal({
  open,
  onClose,
  lookups,
  branches,
  defaultBranchId,
  showBranchSelect,
  onCreated,
}: RegisterAssetModalProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [name, setName] = useState("");
  const [assetCode, setAssetCode] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [category, setCategory] = useState("EQUIPMENT");
  const [locationLabel, setLocationLabel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [acquisitionDate, setAcquisitionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cost, setCost] = useState("12000000");
  const [salvage, setSalvage] = useState("0");
  const [usefulLifeMonths, setUsefulLifeMonths] = useState("48");
  const [depreciationMethod, setDepreciationMethod] = useState<AssetDepreciationMethod>("STRAIGHT_LINE");
  const [totalUnits, setTotalUnits] = useState("");
  const [fiscalGroup, setFiscalGroup] = useState<"" | FiscalDepreciationGroup>("KEL_1");
  const [fiscalMethod, setFiscalMethod] = useState<FiscalDepreciationMethod>("FISCAL_DECLINING_BALANCE");
  const [fundingCoa, setFundingCoa] = useState<"1102" | "1101" | "2101" | "3999">("1102");
  const [supplierId, setSupplierId] = useState("");
  const [activateNow, setActivateNow] = useState(true);
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  const selectedFiscalSpec = FISCAL_GROUPS_OPTIONS.find((g) => g.value === fiscalGroup);
  const costNum = Number(cost) || 0;
  const salvageNum = Number(salvage) || 0;
  const lifeNum = Math.max(1, Number(usefulLifeMonths) || 1);
  const monthlyEstimate =
    depreciationMethod === "DECLINING_BALANCE"
      ? costNum > salvageNum
        ? costNum * (2 / lifeNum)
        : 0
      : depreciationMethod === "UNITS_OF_PRODUCTION"
        ? 0
        : costNum > salvageNum
          ? (costNum - salvageNum) / lifeNum
          : 0;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await runMutation(
      () =>
        createFixedAsset({
          branch_id: branchId || defaultBranchId || undefined,
          name: name.trim(),
          asset_code: assetCode.trim() || undefined,
          asset_tag: assetTag.trim() || undefined,
          category,
          location_label: locationLabel.trim() || null,
          serial_number: serialNumber.trim() || null,
          acquisition_date: acquisitionDate,
          in_service_date: activateNow ? acquisitionDate : null,
          acquisition_cost: costNum,
          salvage_value: salvageNum,
          useful_life_months: lifeNum,
          depreciation_method: depreciationMethod,
          total_units: depreciationMethod === "UNITS_OF_PRODUCTION" && Number(totalUnits) > 0 ? Number(totalUnits) : null,
          fiscal_group: fiscalGroup || null,
          fiscal_depreciation_method: fiscalGroup
            ? (selectedFiscalSpec?.allowsDb ? fiscalMethod : "FISCAL_STRAIGHT_LINE")
            : null,
          funding_coa_code: fundingCoa,
          supplier_id: supplierId || null,
          activate_immediately: activateNow,
          notes: notes.trim() || null,
        }),
      {
        errorFallback: "Failed to register fixed asset.",
        onSuccess: async (res) => {
          setName("");
          setAssetCode("");
          setAssetTag("");
          setLocationLabel("");
          setSerialNumber("");
          setNotes("");
          await onCreated(res.data.asset.id, res.data.asset.asset_code);
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="register-asset-modal-title"
      title="Register New Fixed Asset"
      subtitle="Posts Fixed Asset 1501 recognition & assigns an Asset Tag barcode"
      panelClassName="w-full max-w-xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitLabel={submitting ? "Registering..." : "Register Asset"}
      submitting={submitting}
    >
      <div className="space-y-3 text-xs">
        {showBranchSelect ? (
          <ErpFormField label="Branch" required>
            <ErpSelect value={branchId || defaultBranchId} onChange={(e) => setBranchId(e.target.value)} required>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Asset Name" required>
            <ErpInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Forklift Toyota 2.5T"
            />
          </ErpFormField>
          <ErpFormField label="Category" required>
            <ErpSelect value={category} onChange={(e) => setCategory(e.target.value)}>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <ErpFormField label="Asset Code (Auto if blank)">
            <ErpInput value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="AST-..." />
          </ErpFormField>
          <ErpFormField label="Asset Tag / Barcode">
            <ErpInput value={assetTag} onChange={(e) => setAssetTag(e.target.value)} placeholder="TAG-..." />
          </ErpFormField>
          <ErpFormField label="Serial Number">
            <ErpInput value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} placeholder="SN-..." />
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Physical Location">
            <ErpInput
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder="Warehouse Bay A / Rack 2"
            />
          </ErpFormField>
          <ErpFormField label="Supplier (Optional)">
            <ErpSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Direct Purchase / No Linked Supplier</option>
              {lookups.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <ErpFormField label="Acquisition Date" required>
            <ErpInput
              type="date"
              value={acquisitionDate}
              onChange={(e) => setAcquisitionDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Acquisition Cost (IDR)" required>
            <ErpInput
              type="number"
              min="1"
              step="1000"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Salvage Value">
            <ErpInput
              type="number"
              min="0"
              step="1000"
              value={salvage}
              onChange={(e) => setSalvage(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Useful Life (Months)" required>
            <ErpInput
              type="number"
              min="1"
              max="600"
              value={usefulLifeMonths}
              onChange={(e) => setUsefulLifeMonths(e.target.value)}
              required
            />
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Commercial Method (PSAK 16)" required>
            <ErpSelect
              value={depreciationMethod}
              onChange={(e) => setDepreciationMethod(e.target.value as AssetDepreciationMethod)}
            >
              {COMMERCIAL_DEPRECIATION_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          {depreciationMethod === "UNITS_OF_PRODUCTION" ? (
            <ErpFormField label="Total Estimated Capacity (Units)" required>
              <ErpInput
                type="number"
                min="1"
                step="1"
                value={totalUnits}
                onChange={(e) => setTotalUnits(e.target.value)}
                required
                placeholder="e.g. 100000"
              />
            </ErpFormField>
          ) : (
            <ErpFormField label="Fiscal Group (UU PPh Pasal 11)">
              <ErpSelect
                value={fiscalGroup}
                onChange={(e) => {
                  const next = e.target.value as "" | FiscalDepreciationGroup;
                  setFiscalGroup(next);
                  const spec = FISCAL_GROUPS_OPTIONS.find((g) => g.value === next);
                  if (spec && !spec.allowsDb) {
                    setFiscalMethod("FISCAL_STRAIGHT_LINE");
                  }
                }}
              >
                <option value="">No Fiscal Schedule</option>
                {FISCAL_GROUPS_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          )}
        </div>
        {depreciationMethod === "UNITS_OF_PRODUCTION" ? (
          <ErpFormField label="Fiscal Group (UU PPh Pasal 11)">
            <ErpSelect
              value={fiscalGroup}
              onChange={(e) => {
                const next = e.target.value as "" | FiscalDepreciationGroup;
                setFiscalGroup(next);
                const spec = FISCAL_GROUPS_OPTIONS.find((g) => g.value === next);
                if (spec && !spec.allowsDb) {
                  setFiscalMethod("FISCAL_STRAIGHT_LINE");
                }
              }}
            >
              <option value="">No Fiscal Schedule</option>
              {FISCAL_GROUPS_OPTIONS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
        {fiscalGroup ? (
          <ErpFormField label="Fiscal Depreciation Method">
            <ErpSelect
              value={selectedFiscalSpec?.allowsDb ? fiscalMethod : "FISCAL_STRAIGHT_LINE"}
              onChange={(e) => setFiscalMethod(e.target.value as FiscalDepreciationMethod)}
              disabled={!selectedFiscalSpec?.allowsDb}
            >
              {FISCAL_METHODS_OPTIONS.map((m) => (
                <option
                  key={m.value}
                  value={m.value}
                  disabled={m.value === "FISCAL_DECLINING_BALANCE" && !selectedFiscalSpec?.allowsDb}
                >
                  {m.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
        <div className="grid items-end gap-3 sm:grid-cols-2">
          <ErpFormField label="Acquisition Settlement COA" required>
            <ErpSelect value={fundingCoa} onChange={(e) => setFundingCoa(e.target.value as typeof fundingCoa)}>
              {FUNDING_COA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
            <p className="font-mono text-[10px] uppercase text-muted">
              {depreciationMethod === "UNITS_OF_PRODUCTION"
                ? "Units-of-Production Rate"
                : depreciationMethod === "DECLINING_BALANCE"
                  ? "Est. Month-1 Declining Charge"
                  : "Est. Straight-Line / Month"}
            </p>
            <p className="font-semibold text-ink">
              {depreciationMethod === "UNITS_OF_PRODUCTION" && Number(totalUnits) > 0
                ? `${formatIdr((costNum - salvageNum) / Number(totalUnits))} / unit`
                : formatIdr(monthlyEstimate)}
            </p>
          </div>
        </div>
        <ErpCheckboxField
          boxed
          checked={activateNow}
          onChange={(e) => setActivateNow(e.target.checked)}
          label="Activate IN_SERVICE immediately"
          description="Uncheck to leave in ASSET_REGISTERED until commissioned at branch."
        />
        <ErpFormField label="Notes">
          <ErpTextarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Condition, warranty terms, or delivery notes..."
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
