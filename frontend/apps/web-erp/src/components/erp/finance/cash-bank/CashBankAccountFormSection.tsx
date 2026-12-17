"use client";

import {
  CASH_BANK_ACCOUNT_TYPE_META,
  CASH_BANK_ACCOUNT_TYPE_OPTIONS,
  type CashBankAccountFormValues,
} from "@/components/erp/finance/cash-bank/cashBankAccountFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitCollapsibleSection,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";

interface CashBankAccountFormSectionProps {
  values: CashBankAccountFormValues;
  disabled: boolean;
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  activeBranches: ActiveModuleBranch[];
  onBranchChange: (branchId: string) => void;
  onChange: (patch: Partial<CashBankAccountFormValues>) => void;
}

/**
 * Architectural left-hand form canvas for creating a Cash, Bank, or Clearing account.
 */
export function CashBankAccountFormSection({
  values,
  disabled,
  isAllBranchesScope,
  effectiveBranchId,
  effectiveBranch,
  activeBranches,
  onBranchChange,
  onChange,
}: CashBankAccountFormSectionProps) {
  const typeMeta = CASH_BANK_ACCOUNT_TYPE_META[values.accountType];

  return (
    <ErpSplitFormCanvas>
      <ErpSplitFormSection
        title="Account Identity"
        description="Define the account type, display name, and operating branch scope."
      >
        <div className="space-y-5">
          <ErpFormField
            htmlFor="cb-account-type"
            label="Account Type"
            required
            hint={typeMeta.hint}
          >
            <ErpSegmentedControl
              id="cb-account-type"
              ariaLabel="Account Type"
              options={CASH_BANK_ACCOUNT_TYPE_OPTIONS}
              value={values.accountType}
              onChange={(next) => onChange({ accountType: next })}
              disabled={disabled}
            />
          </ErpFormField>

          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <ErpFormField htmlFor="cb-account-name" label="Account Name" required>
              <ErpInput
                id="cb-account-name"
                name="name"
                required
                disabled={disabled}
                maxLength={120}
                placeholder={typeMeta.namePlaceholder}
                value={values.name}
                onChange={(e) => onChange({ name: e.target.value })}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpBranchScopeField
              id="cb-branch-id"
              variant="sheet"
              isAllBranchesScope={isAllBranchesScope}
              effectiveBranchId={effectiveBranchId}
              effectiveBranch={effectiveBranch}
              activeBranches={activeBranches}
              onChange={onBranchChange}
            />
          </div>
        </div>
      </ErpSplitFormSection>

      <ErpSplitCollapsibleSection
        open={typeMeta.showsInstitution}
        title={typeMeta.institutionSectionTitle}
        description={typeMeta.institutionSectionDescription}
      >
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField htmlFor="cb-bank-name" label={typeMeta.bankLabel}>
            <ErpInput
              id="cb-bank-name"
              name="bank_name"
              disabled={disabled}
              maxLength={100}
              placeholder={typeMeta.bankPlaceholder}
              value={values.bankName}
              onChange={(e) => onChange({ bankName: e.target.value })}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="cb-account-number"
            label={typeMeta.accountNumberLabel}
          >
            <ErpInput
              id="cb-account-number"
              name="account_number"
              disabled={disabled}
              maxLength={60}
              mono
              placeholder={typeMeta.accountNumberPlaceholder}
              value={values.accountNumber}
              onChange={(e) => onChange({ accountNumber: e.target.value })}
              noMargin
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>
      </ErpSplitCollapsibleSection>

      <ErpSplitFormSection
        title="Opening Balance & Ledger"
        description="Set the starting ledger balance and optional Chart of Accounts code override."
      >
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <ErpFormField
            htmlFor="cb-opening-bal"
            label="Opening Balance"
            hint="Initial book balance in IDR recorded upon account creation."
          >
            <ErpAffixedInput
              id="cb-opening-bal"
              name="opening_balance"
              type="number"
              min="0"
              step="1"
              disabled={disabled}
              placeholder="0"
              value={values.openingBalance}
              onChange={(e) => onChange({ openingBalance: e.target.value })}
              prefix="Rp"
              containerClassName="mt-1.5 h-10 gap-2 bg-surface border-line-strong/80 px-3 shadow-2xs"
              inputClassName="text-[13px]"
            />
          </ErpFormField>

            <ErpFormField
              htmlFor="cb-coa-code"
              label="COA Code Override"
              hint="Leave blank to link automatically to the default Cash/Bank COA."
            >
              <ErpInput
                id="cb-coa-code"
                name="coa_code"
                disabled={disabled}
                maxLength={30}
                mono
                placeholder="e.g., 1110 (optional)"
                value={values.coaCode}
                onChange={(e) => onChange({ coaCode: e.target.value })}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpFormField
            htmlFor="cb-currency-code"
            label="Account Currency"
            hint="Functional base is IDR; choose USD/SGD/EUR for foreign currency bank accounts."
          >
            <ErpSelect
              id="cb-currency-code"
              name="currency_code"
              disabled={disabled}
              noMargin
              value={values.currencyCode}
              onChange={(e) => onChange({ currencyCode: e.target.value })}
              className={ERP_SPLIT_INPUT_CLASS}
            >
              <option value="IDR">IDR (Indonesian Rupiah)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="SGD">SGD (Singapore Dollar)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="JPY">JPY (Japanese Yen)</option>
            </ErpSelect>
          </ErpFormField>
      </ErpSplitFormSection>
    </ErpSplitFormCanvas>
  );
}
