"use client";

import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  isValidYearMonth,
  TAX_AMENDMENT_TYPE_META,
  TAX_AMENDMENT_TYPE_OPTIONS,
  type TaxAmendmentFormValues,
} from "@/components/erp/finance/periods-claims/taxAmendmentFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpSplitNotesSection } from "@/components/erp/shared/documents/ErpSplitNotesSection";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface TaxAmendmentFormSectionProps {
  values: TaxAmendmentFormValues;
  parsedDpp: number | null;
  disabled: boolean;
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  activeBranches: ActiveModuleBranch[];
  onBranchChange: (branchId: string) => void;
  onChange: (patch: Partial<TaxAmendmentFormValues>) => void;
  onApplyStatutoryRate: () => void;
}

/**
 * Quiet-luxury left-hand form canvas for creating a Tax Amendment (SPT Pembetulan) draft.
 */
export function TaxAmendmentFormSection({
  values,
  parsedDpp,
  disabled,
  isAllBranchesScope,
  effectiveBranchId,
  effectiveBranch,
  activeBranches,
  onBranchChange,
  onChange,
  onApplyStatutoryRate,
}: TaxAmendmentFormSectionProps) {
  const typeMeta = TAX_AMENDMENT_TYPE_META[values.taxType];
  const trimmedOrig = values.originalPeriod.trim();
  const trimmedAmended = values.amendedPeriod.trim();
  const origValid = isValidYearMonth(trimmedOrig);
  const amendedValid = isValidYearMonth(trimmedAmended);

  return (
    <ErpSplitFormCanvas>
      <ErpSplitFormSection
        title="Classification & Filing Periods"
        description="Select the tax classification, operating branch scope, and reporting periods."
      >
        <div className="space-y-5">
          <ErpFormField
            htmlFor="tax-amend-type"
            label="Tax Type"
            required
            hint={typeMeta.hint}
          >
            <ErpSegmentedControl
              id="tax-amend-type"
              ariaLabel="Tax Type"
              options={TAX_AMENDMENT_TYPE_OPTIONS}
              value={values.taxType}
              onChange={(next) => onChange({ taxType: next })}
              disabled={disabled}
            />
          </ErpFormField>

          <ErpBranchScopeField
            id="tax-amend-branch"
            variant="sheet"
            isAllBranchesScope={isAllBranchesScope}
            effectiveBranchId={effectiveBranchId}
            effectiveBranch={effectiveBranch}
            activeBranches={activeBranches}
            onChange={onBranchChange}
            disabled={disabled}
          />

          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="tax-amend-period"
              label="Original Period (YYYY-MM)"
              required
              hint="Tax period being amended (e.g. 2026-10)."
              labelAction={
                origValid ? (
                  <span className="text-[11px] font-medium text-ink">
                    {formatYearMonth(trimmedOrig)}
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-muted">
                    Format: YYYY-MM
                  </span>
                )
              }
            >
              <ErpInput
                id="tax-amend-period"
                name="original_period_ym"
                required
                noMargin
                mono
                pattern="\d{4}-(0[1-9]|1[0-2])"
                value={values.originalPeriod}
                onChange={(e) => onChange({ originalPeriod: e.target.value })}
                placeholder="YYYY-MM"
                disabled={disabled}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor="tax-amend-amended-period"
              label="Amended Period (YYYY-MM)"
              hint="Optional. Defaults to the current reporting period if blank."
              labelAction={
                trimmedAmended ? (
                  amendedValid ? (
                    <span className="text-[11px] font-medium text-ink">
                      {formatYearMonth(trimmedAmended)}
                    </span>
                  ) : (
                    <span className="text-[11px] text-danger-ink">
                      Invalid format
                    </span>
                  )
                ) : (
                  <span className="text-[11px] text-muted">Current Period</span>
                )
              }
            >
              <ErpInput
                id="tax-amend-amended-period"
                name="amended_period_ym"
                noMargin
                mono
                pattern="\d{4}-(0[1-9]|1[0-2])"
                value={values.amendedPeriod}
                onChange={(e) => onChange({ amendedPeriod: e.target.value })}
                placeholder="Optional YYYY-MM"
                disabled={disabled}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>
        </div>
      </ErpSplitFormSection>

      <ErpSplitFormSection
        title="Tax Base & Amended Amount"
        description="Record the adjusted Dasar Pengenaan Pajak (DPP) and resulting tax amount in IDR."
      >
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor="tax-amend-dpp"
            label="DPP (Tax Base)"
            required
            hint="Amended taxable base (Dasar Pengenaan Pajak) in IDR."
          >
            <ErpAffixedInput
              id="tax-amend-dpp"
              name="dpp_amount"
              type="number"
              min="0"
              step="any"
              required
              disabled={disabled}
              placeholder="0"
              value={values.dppAmount}
              onChange={(e) => onChange({ dppAmount: e.target.value })}
              prefix="Rp"
              containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
              inputClassName="text-[13px]"
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="tax-amend-amount"
            label="Tax Amount"
            required
            hint="Resulting amended tax liability for this period."
            labelAction={
              typeMeta.defaultRate !== null && typeMeta.rateLabel ? (
                <button
                  type="button"
                  onClick={onApplyStatutoryRate}
                  disabled={disabled || parsedDpp === null || parsedDpp <= 0}
                  className="text-[11px] font-medium text-accent transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Apply {typeMeta.rateLabel}
                </button>
              ) : (
                <span className="text-[11px] text-muted">Progressive</span>
              )
            }
          >
            <ErpAffixedInput
              id="tax-amend-amount"
              name="tax_amount"
              type="number"
              min="0"
              step="any"
              required
              disabled={disabled}
              placeholder="0"
              value={values.taxAmount}
              onChange={(e) => onChange({ taxAmount: e.target.value })}
              prefix="Rp"
              containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
              inputClassName="text-[13px]"
            />
          </ErpFormField>
        </div>
      </ErpSplitFormSection>

      <ErpSplitNotesSection
        id="tax-amend-notes"
        title="Amendment Notes"
        description="Optional context for auditors, supporting references, or DJP filing remarks."
        label="Notes"
        placeholder="Describe the adjustment reason or supporting reference..."
        value={values.notes}
        onChange={(next) => onChange({ notes: next })}
        maxLength={500}
        rows={3}
        disabled={disabled}
      />
    </ErpSplitFormCanvas>
  );
}
