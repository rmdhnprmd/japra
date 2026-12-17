"use client";

import type {
  PurchasingWithholdingCategory,
  PurchasingWithholdingMappingDto,
} from "@japra/api-contract";
import { useEffect, useMemo, useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { fetchPurchasingWithholdingMappings } from "@/lib/workspace/workspaceClient";
import { formatIdr } from "@/lib/workspace/formatters";

export interface PurchasingWithholdingFormState {
  enabled: boolean;
  mappingId: string;
  category: PurchasingWithholdingCategory;
  objectCode: string;
  taxRate: string;
  dppAmount: string;
  withheldAmount: string;
  certificateNumber: string;
  certificateDate: string;
}

export function createInitialWithholdingState(): PurchasingWithholdingFormState {
  return {
    enabled: false,
    mappingId: "",
    category: "PPH_23",
    objectCode: "24-104-01",
    taxRate: "2",
    dppAmount: "",
    withheldAmount: "",
    certificateNumber: "",
    certificateDate: "",
  };
}

const STATUTORY_FALLBACK: Record<
  PurchasingWithholdingCategory,
  { rateNpwp: number; rateNonNpwp: number; objectCode: string }
> = {
  PPH_23: { rateNpwp: 2, rateNonNpwp: 4, objectCode: "24-104-01" },
  PPH_4_2: { rateNpwp: 10, rateNonNpwp: 10, objectCode: "28-403-01" },
  PPH_22: { rateNpwp: 1.5, rateNonNpwp: 3, objectCode: "22-101-01" },
};

export function computeEffectiveWithheldAmount(
  state: PurchasingWithholdingFormState,
  defaultDpp: number,
): number {
  if (!state.enabled) return 0;
  const explicit = Number(state.withheldAmount);
  if (state.withheldAmount.trim() !== "" && Number.isFinite(explicit) && explicit >= 0) {
    return Math.round(explicit * 100) / 100;
  }
  const dpp =
    state.dppAmount.trim() !== "" && Number(state.dppAmount) > 0
      ? Number(state.dppAmount)
      : Math.max(0, defaultDpp);
  const rate = Math.max(0, Number(state.taxRate) || 0);
  return Math.round(dpp * (rate / 100) * 100) / 100;
}

interface PurchasingWithholdingSectionProps {
  idPrefix: string;
  title?: string;
  description?: string;
  hasNpwp: boolean;
  supplierNpwp?: string | null;
  defaultDpp: number;
  grossAmount: number;
  value: PurchasingWithholdingFormState;
  onChange: (next: PurchasingWithholdingFormState) => void;
  disabled?: boolean;
  netLabel?: string;
}

export function PurchasingWithholdingSection({
  idPrefix,
  title = "Withholding Tax (PPh 23 / PPh 4(2) / PPh 22)",
  description = "Auto-computes NPWP vs non-NPWP withholding rates, reduces cash/AP payable, and generates Bukti Potong for e-Bupot Unifikasi.",
  hasNpwp,
  supplierNpwp,
  defaultDpp,
  grossAmount,
  value,
  onChange,
  disabled = false,
  netLabel = "Net Payable / Cash Disbursed",
}: PurchasingWithholdingSectionProps) {
  const [mappings, setMappings] = useState<PurchasingWithholdingMappingDto[]>([]);

  useEffect(() => {
    let active = true;
    fetchPurchasingWithholdingMappings()
      .then((res) => {
        if (active && res.ok && res.data?.data) {
          setMappings(res.data.data);
        }
      })
      .catch(() => {
        // fallback to statutory defaults silently
      });
    return () => {
      active = false;
    };
  }, []);

  const effectiveWithheld = useMemo(
    () => computeEffectiveWithheldAmount(value, defaultDpp),
    [value, defaultDpp],
  );
  const netPayable = Math.max(0, Math.round((grossAmount - effectiveWithheld) * 100) / 100);

  function applyMapping(mappingId: string) {
    const found = mappings.find((m) => m.id === mappingId);
    if (!found) {
      const cat = value.category;
      const fb = STATUTORY_FALLBACK[cat];
      const rate = hasNpwp ? fb.rateNpwp : fb.rateNonNpwp;
      const dpp = Number(value.dppAmount) > 0 ? Number(value.dppAmount) : defaultDpp;
      onChange({
        ...value,
        mappingId: "",
        taxRate: String(rate),
        objectCode: fb.objectCode,
        withheldAmount: dpp > 0 ? String(Math.round(dpp * (rate / 100) * 100) / 100) : "",
      });
      return;
    }
    const category = found.tax_category as PurchasingWithholdingCategory;
    const rate = hasNpwp ? found.rate_npwp : found.rate_non_npwp;
    const dpp = Number(value.dppAmount) > 0 ? Number(value.dppAmount) : defaultDpp;
    onChange({
      ...value,
      mappingId: found.id,
      category,
      objectCode: found.tax_object_code,
      taxRate: String(rate),
      withheldAmount: dpp > 0 ? String(Math.round(dpp * (rate / 100) * 100) / 100) : "",
    });
  }

  function handleCategoryChange(nextCategory: PurchasingWithholdingCategory) {
    const fb = STATUTORY_FALLBACK[nextCategory];
    const rate = hasNpwp ? fb.rateNpwp : fb.rateNonNpwp;
    const dpp = Number(value.dppAmount) > 0 ? Number(value.dppAmount) : defaultDpp;
    onChange({
      ...value,
      mappingId: "",
      category: nextCategory,
      objectCode: fb.objectCode,
      taxRate: String(rate),
      withheldAmount: dpp > 0 ? String(Math.round(dpp * (rate / 100) * 100) / 100) : "",
    });
  }

  return (
    <ErpSplitFormSection title={title} description={description}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              id={`${idPrefix}-pph-enabled`}
              type="checkbox"
              checked={value.enabled}
              disabled={disabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                const fb = STATUTORY_FALLBACK[value.category];
                const rate = hasNpwp ? fb.rateNpwp : fb.rateNonNpwp;
                const dpp = Number(value.dppAmount) > 0 ? Number(value.dppAmount) : defaultDpp;
                onChange({
                  ...value,
                  enabled,
                  taxRate: value.taxRate || String(rate),
                  dppAmount: value.dppAmount || (defaultDpp > 0 ? String(defaultDpp) : ""),
                  withheldAmount:
                    enabled && !value.withheldAmount && dpp > 0
                      ? String(Math.round(dpp * (rate / 100) * 100) / 100)
                      : value.withheldAmount,
                });
              }}
              className="size-4 rounded border-line"
            />
            <span className="font-medium">Apply PPh Withholding (Potong PPh)</span>
          </label>
          <span className="rounded-lg border border-line bg-bg/60 px-2.5 py-1 font-mono text-[11px] text-muted">
            {hasNpwp
              ? `NPWP: ${supplierNpwp ?? "Verified"} (Standard Rate)`
              : "No NPWP (Higher Non-NPWP Rate Applies)"}
          </span>
        </div>

        {value.enabled ? (
          <div className="grid gap-3 rounded-xl border border-line bg-bg/35 p-4 sm:grid-cols-12">
            <ErpFormField
              htmlFor={`${idPrefix}-pph-mapping`}
              label="Tax Object Mapping (Optional)"
              size="compact"
              className="sm:col-span-6"
            >
              <ErpSelect
                id={`${idPrefix}-pph-mapping`}
                noMargin
                sizeVariant="compact"
                disabled={disabled}
                value={value.mappingId}
                onChange={(e) => applyMapping(e.target.value)}
              >
                <option value="">Manual Statutory Rate</option>
                {mappings.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({hasNpwp ? `${m.rate_npwp}% NPWP` : `${m.rate_non_npwp}% Non-NPWP`})
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-pph-cat`}
              label="PPh Type"
              size="compact"
              className="sm:col-span-3"
            >
              <ErpSelect
                id={`${idPrefix}-pph-cat`}
                noMargin
                sizeVariant="compact"
                disabled={disabled}
                value={value.category}
                onChange={(e) =>
                  handleCategoryChange(e.target.value as PurchasingWithholdingCategory)
                }
              >
                <option value="PPH_23">PPh 23 (Jasa / Sewa)</option>
                <option value="PPH_4_2">PPh 4(2) Final</option>
                <option value="PPH_22">PPh 22 (Impor / Barang)</option>
              </ErpSelect>
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-pph-obj`}
              label="Kode Objek Pajak"
              size="compact"
              className="sm:col-span-3"
            >
              <ErpInput
                id={`${idPrefix}-pph-obj`}
                noMargin
                mono
                sizeVariant="compact"
                disabled={disabled}
                value={value.objectCode}
                onChange={(e) => onChange({ ...value, objectCode: e.target.value })}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-pph-dpp`}
              label="DPP Base"
              size="compact"
              className="sm:col-span-4"
            >
              <ErpInput
                id={`${idPrefix}-pph-dpp`}
                type="number"
                min="0"
                step="any"
                noMargin
                mono
                sizeVariant="compact"
                disabled={disabled}
                placeholder={String(defaultDpp)}
                value={value.dppAmount}
                onChange={(e) => {
                  const dppVal = e.target.value;
                  const numDpp = Number(dppVal) || 0;
                  const rate = Number(value.taxRate) || 0;
                  onChange({
                    ...value,
                    dppAmount: dppVal,
                    withheldAmount:
                      numDpp > 0 ? String(Math.round(numDpp * (rate / 100) * 100) / 100) : "",
                  });
                }}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-pph-rate`}
              label="Tarif (%)"
              size="compact"
              className="sm:col-span-2"
            >
              <ErpInput
                id={`${idPrefix}-pph-rate`}
                type="number"
                min="0"
                max="100"
                step="0.01"
                noMargin
                mono
                sizeVariant="compact"
                disabled={disabled}
                value={value.taxRate}
                onChange={(e) => {
                  const rateVal = e.target.value;
                  const numDpp =
                    Number(value.dppAmount) > 0 ? Number(value.dppAmount) : defaultDpp;
                  const rate = Number(rateVal) || 0;
                  onChange({
                    ...value,
                    taxRate: rateVal,
                    withheldAmount:
                      numDpp > 0 ? String(Math.round(numDpp * (rate / 100) * 100) / 100) : "",
                  });
                }}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-pph-amt`}
              label="PPh Withheld"
              size="compact"
              className="sm:col-span-6"
            >
              <ErpInput
                id={`${idPrefix}-pph-amt`}
                type="number"
                min="0"
                step="any"
                noMargin
                mono
                sizeVariant="compact"
                disabled={disabled}
                value={value.withheldAmount}
                onChange={(e) => onChange({ ...value, withheldAmount: e.target.value })}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-bupot-no`}
              label="No. Bukti Potong (Optional · Auto BUPOT if blank)"
              size="compact"
              className="sm:col-span-6"
            >
              <ErpInput
                id={`${idPrefix}-bupot-no`}
                noMargin
                mono
                sizeVariant="compact"
                disabled={disabled}
                placeholder="Auto-generated BUPOT-..."
                value={value.certificateNumber}
                onChange={(e) => onChange({ ...value, certificateNumber: e.target.value })}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor={`${idPrefix}-bupot-date`}
              label="Bukti Potong Date"
              size="compact"
              className="sm:col-span-6"
            >
              <ErpInput
                id={`${idPrefix}-bupot-date`}
                type="date"
                noMargin
                sizeVariant="compact"
                disabled={disabled}
                value={value.certificateDate}
                onChange={(e) => onChange({ ...value, certificateDate: e.target.value })}
              />
            </ErpFormField>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5 text-xs sm:col-span-12">
              <span className="text-muted">
                Withheld PPh: <strong className="font-mono text-ink">{formatIdr(effectiveWithheld)}</strong>
              </span>
              <span className="text-muted">
                {netLabel}:{" "}
                <strong className="font-mono text-ink">{formatIdr(netPayable)}</strong>
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </ErpSplitFormSection>
  );
}
