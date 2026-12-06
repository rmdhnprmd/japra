"use client";

import { ReceiptText } from "lucide-react";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";

export type TaxAmendmentType = "PPN" | "PB1" | "PPH21" | "PPH23";

export const TAX_AMENDMENT_TYPES: Array<{
  value: TaxAmendmentType;
  label: string;
}> = [
  { value: "PPN", label: "PPN" },
  { value: "PB1", label: "PB1 (Resto)" },
  { value: "PPH21", label: "PPh 21" },
  { value: "PPH23", label: "PPh 23" },
];

interface TaxAmendmentFormSectionProps {
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  activeBranches: ActiveModuleBranch[];
  originalPeriod: string;
  amendedPeriod: string;
  taxType: TaxAmendmentType;
  dppAmount: string;
  taxAmount: string;
  notes: string;
  onBranchChange: (value: string) => void;
  onOriginalPeriodChange: (value: string) => void;
  onAmendedPeriodChange: (value: string) => void;
  onTaxTypeChange: (value: TaxAmendmentType) => void;
  onDppAmountChange: (value: string) => void;
  onTaxAmountChange: (value: string) => void;
  onNotesChange: (value: string) => void;
}

export function TaxAmendmentFormSection({
  isAllBranchesScope,
  effectiveBranchId,
  activeBranches,
  originalPeriod,
  amendedPeriod,
  taxType,
  dppAmount,
  taxAmount,
  notes,
  onBranchChange,
  onOriginalPeriodChange,
  onAmendedPeriodChange,
  onTaxTypeChange,
  onDppAmountChange,
  onTaxAmountChange,
  onNotesChange,
}: TaxAmendmentFormSectionProps) {
  return (
    <ErpFormSectionCard
      icon={ReceiptText}
      title="Tax Amendment Details"
      description="Specify the original tax period, tax classification, DPP, and amended tax amount."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {isAllBranchesScope && activeBranches.length > 0 ? (
          <ErpFormField
            htmlFor="tax-amend-branch"
            label="Target Branch"
            required
            className="sm:col-span-2"
          >
            <ErpSelect
              id="tax-amend-branch"
              name="branch_id"
              required
              value={effectiveBranchId}
              onChange={(e) => onBranchChange(e.target.value)}
            >
              {activeBranches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name} ({branch.code})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}

        <ErpFormField
          htmlFor="tax-amend-period"
          label="Original Period (YYYY-MM)"
          required
          hint="Tax period being amended (e.g. 2026-10)."
        >
          <ErpInput
            id="tax-amend-period"
            name="original_period_ym"
            required
            mono
            pattern="\d{4}-(0[1-9]|1[0-2])"
            value={originalPeriod}
            onChange={(e) => onOriginalPeriodChange(e.target.value)}
            placeholder="YYYY-MM"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="tax-amend-amended-period"
          label="Amended Period (YYYY-MM)"
          hint="Optional. Defaults to the current reporting period if left blank."
        >
          <ErpInput
            id="tax-amend-amended-period"
            name="amended_period_ym"
            mono
            pattern="\d{4}-(0[1-9]|1[0-2])"
            value={amendedPeriod}
            onChange={(e) => onAmendedPeriodChange(e.target.value)}
            placeholder="Optional YYYY-MM"
          />
        </ErpFormField>

        <ErpFormField htmlFor="tax-amend-type" label="Tax Type" required>
          <ErpSelect
            id="tax-amend-type"
            name="tax_type"
            value={taxType}
            onChange={(e) =>
              onTaxTypeChange(e.target.value as TaxAmendmentType)
            }
          >
            {TAX_AMENDMENT_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="tax-amend-dpp" label="DPP (IDR)" required>
          <ErpInput
            id="tax-amend-dpp"
            name="dpp_amount"
            type="number"
            min="0"
            step="any"
            required
            mono
            value={dppAmount}
            onChange={(e) => onDppAmountChange(e.target.value)}
            placeholder="DPP"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="tax-amend-amount"
          label="Tax Amount (IDR)"
          required
          className="sm:col-span-2"
        >
          <ErpInput
            id="tax-amend-amount"
            name="tax_amount"
            type="number"
            min="0"
            step="any"
            required
            mono
            value={taxAmount}
            onChange={(e) => onTaxAmountChange(e.target.value)}
            placeholder="Tax Amount"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="tax-amend-notes"
          label="Amendment Notes"
          hint="Optional context for auditors or DJP filing references (max 500 characters)."
          className="sm:col-span-2"
        >
          <ErpTextarea
            id="tax-amend-notes"
            name="notes"
            rows={3}
            maxLength={500}
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Describe the adjustment reason or supporting reference..."
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
