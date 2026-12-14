"use client";

import type { BusinessUnitSummaryDto } from "@japra/api-contract";
import { MapPin, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { createBranch } from "@/lib/workspace/workspaceClient";
import {
  BranchAddonModulesField,
  BranchAddressField,
  BranchNameField,
  BranchPhoneField,
  BranchTaxSchemeField,
  BranchTimezoneField,
} from "./BranchFormFields";
import { getUnitCatalogDefaults, mergeBranchModules } from "./branchOptions";

interface CreateBranchFormProps {
  activeUnits: BusinessUnitSummaryDto[];
  allowedAddons?: readonly string[];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: () => Promise<void> | void;
}

export function CreateBranchForm({
  activeUnits,
  allowedAddons,
  onBeforeSubmit,
  onError,
  onCreated,
}: CreateBranchFormProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [branchUnitId, setBranchUnitId] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [branchTimezone, setBranchTimezone] = useState("Asia/Jakarta");
  const [branchTaxScheme, setBranchTaxScheme] = useState("PPN");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchPhone, setBranchPhone] = useState("");
  const [customAddons, setCustomAddons] = useState<string[] | null>(null);

  const effectiveUnitId = branchUnitId || activeUnits[0]?.id || "";
  const selectedUnit = activeUnits.find((u) => u.id === effectiveUnitId);
  const catalogDefaults = getUnitCatalogDefaults(selectedUnit?.unit_type ?? "RETAIL");
  const allowedAddonSet = allowedAddons
    ? new Set(allowedAddons.map((code) => code.toUpperCase()))
    : null;
  const defaultAddons = catalogDefaults.defaultAddons.filter(
    (code) => !allowedAddonSet || allowedAddonSet.has(code),
  );
  const selectedAddons = customAddons ?? defaultAddons;

  function handleToggleAddon(code: string) {
    const normalized = code.toUpperCase();
    const base = customAddons ?? defaultAddons;
    setCustomAddons(
      base.includes(normalized)
        ? base.filter((item) => item !== normalized)
        : [...base, normalized],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        createBranch({
          business_unit_id: effectiveUnitId,
          code: branchCode,
          name: branchName,
          timezone: branchTimezone,
          tax_scheme: branchTaxScheme,
          address: branchAddress.trim() || undefined,
          phone_number: branchPhone.trim() || undefined,
          active_modules: mergeBranchModules(catalogDefaults.coreModules, selectedAddons),
        }),
      {
        errorFallback: "Failed to add branch.",
        onError: (res) => onError(res.data, "Failed to add branch."),
        onSuccess: async () => {
          setBranchCode("");
          setBranchName("");
          setBranchAddress("");
          setBranchPhone("");
          setCustomAddons(null);
          await onCreated();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={MapPin}
        title="Add New Branch"
        headerBorder={false}
        className="space-y-3"
      >
      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="create-branch-unit" label="Business Unit" size="compact" labelTone="muted" required>
          <ErpSelect
            id="create-branch-unit"
            required
            value={effectiveUnitId}
            onChange={(e) => setBranchUnitId(e.target.value)}
          >
            <option value="">Select a business unit...</option>
            {activeUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name} ({formatEnumLabel(unit.unit_type)})
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="create-branch-code" label="Branch Code" size="compact" labelTone="muted" required>
          <ErpInput
            id="create-branch-code"
            type="text"
            required
            mono
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
            placeholder="JKT-02"
          />
        </ErpFormField>

        <BranchNameField
          id="create-branch-name"
          value={branchName}
          onChange={setBranchName}
          placeholder="Kemang Branch"
        />

        <BranchTimezoneField
          id="create-branch-tz"
          value={branchTimezone}
          onChange={setBranchTimezone}
        />

        <BranchTaxSchemeField
          id="create-branch-tax"
          value={branchTaxScheme}
          onChange={setBranchTaxScheme}
          labelMode="create"
        />

        <BranchAddressField
          id="create-branch-address"
          label="Address (Optional)"
          value={branchAddress}
          onChange={setBranchAddress}
          placeholder="Jl. Kemang Raya No. 10"
        />

        <BranchPhoneField
          id="create-branch-phone"
          label="Phone Number (Optional)"
          value={branchPhone}
          onChange={setBranchPhone}
        />
      </div>

      <BranchAddonModulesField
        idPrefix="create-branch-addon"
        selectedAddons={selectedAddons}
        allowedAddons={allowedAddons}
        onToggle={handleToggleAddon}
        disabled={isPending}
      />

      <ErpButton type="submit" variant="cta" disabled={isPending || !effectiveUnitId}>
        <Plus className="size-3.5" aria-hidden />
        <span>Save Branch</span>
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
