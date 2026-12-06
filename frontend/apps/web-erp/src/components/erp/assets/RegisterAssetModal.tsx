"use client";

import type { AssetsOverviewResponse } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpModalError, ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalChrome";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { createFixedAsset } from "@/lib/workspace/client/assetsClient";
import { formatIdr } from "@/lib/workspace/formatters";
import { ASSET_CATEGORIES, FUNDING_COA_OPTIONS } from "./assetStatusMeta";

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
  const [fundingCoa, setFundingCoa] = useState<"1102" | "1101" | "2101" | "3999">("1102");
  const [supplierId, setSupplierId] = useState("");
  const [activateNow, setActivateNow] = useState(true);
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  const costNum = Number(cost) || 0;
  const salvageNum = Number(salvage) || 0;
  const lifeNum = Math.max(1, Number(usefulLifeMonths) || 1);
  const monthlyEstimate = costNum > salvageNum ? (costNum - salvageNum) / lifeNum : 0;

  async function handleSubmit(e: React.FormEvent) {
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
    <ErpModal open={open} onClose={onClose} ariaLabel="Register Fixed Asset" panelClassName="max-w-xl">
      <ErpModalFrame eyebrow="PHYSICAL ASSET REGISTER" title="Register New Fixed Asset" subtitle="Posts Fixed Asset 1501 recognition & assigns an Asset Tag barcode" onClose={onClose}>
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <ErpModalError message={errorMessage} />
          {showBranchSelect ? (
            <ErpFormField label="Branch" required>
              <ErpSelect value={branchId || defaultBranchId} onChange={(e) => setBranchId(e.target.value)} required>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </ErpSelect>
            </ErpFormField>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <ErpFormField label="Asset Name" required>
              <ErpInput value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Forklift Toyota 2.5T" />
            </ErpFormField>
            <ErpFormField label="Category" required>
              <ErpSelect value={category} onChange={(e) => setCategory(e.target.value)}>
                {ASSET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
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
              <ErpInput value={locationLabel} onChange={(e) => setLocationLabel(e.target.value)} placeholder="Warehouse Bay A / Rack 2" />
            </ErpFormField>
            <ErpFormField label="Supplier (Optional)">
              <ErpSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Direct Purchase / No Linked Supplier</option>
                {lookups.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
              </ErpSelect>
            </ErpFormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <ErpFormField label="Acquisition Date" required>
              <ErpInput type="date" value={acquisitionDate} onChange={(e) => setAcquisitionDate(e.target.value)} required />
            </ErpFormField>
            <ErpFormField label="Acquisition Cost (IDR)" required>
              <ErpInput type="number" min="1" step="1000" value={cost} onChange={(e) => setCost(e.target.value)} required />
            </ErpFormField>
            <ErpFormField label="Salvage Value">
              <ErpInput type="number" min="0" step="1000" value={salvage} onChange={(e) => setSalvage(e.target.value)} />
            </ErpFormField>
            <ErpFormField label="Useful Life (Months)" required>
              <ErpInput type="number" min="1" max="600" value={usefulLifeMonths} onChange={(e) => setUsefulLifeMonths(e.target.value)} required />
            </ErpFormField>
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-2">
            <ErpFormField label="Acquisition Settlement COA" required>
              <ErpSelect value={fundingCoa} onChange={(e) => setFundingCoa(e.target.value as typeof fundingCoa)}>
                {FUNDING_COA_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </ErpSelect>
            </ErpFormField>
            <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
              <p className="font-mono text-[10px] uppercase text-muted">Est. Straight-Line / Month</p>
              <p className="font-semibold text-ink">{formatIdr(monthlyEstimate)}</p>
            </div>
          </div>
          <ErpCheckboxField boxed checked={activateNow} onChange={(e) => setActivateNow(e.target.checked)} label="Activate IN_SERVICE immediately" description="Uncheck to leave in ASSET_REGISTERED until commissioned at branch." />
          <ErpFormField label="Notes">
            <ErpTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Condition, warranty terms, or delivery notes..." />
          </ErpFormField>
          <ErpModalFooter onCancel={onClose} submitLabel={submitting ? "Registering..." : "Register Asset"} submitTone="accent" submitting={submitting} />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
