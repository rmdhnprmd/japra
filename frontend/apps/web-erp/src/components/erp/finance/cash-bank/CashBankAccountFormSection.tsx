"use client";

import { Landmark } from "lucide-react";
import {
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";

export type CashBankAccountType = "BANK" | "CASH" | "XENDIT_CLEARING";

interface CashBankAccountFormSectionProps {
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  activeBranches: ActiveModuleBranch[];
  name: string;
  accountType: CashBankAccountType;
  bankName: string;
  accountNumber: string;
  openingBalance: string;
  coaCode: string;
  onBranchChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onAccountTypeChange: (value: CashBankAccountType) => void;
  onBankNameChange: (value: string) => void;
  onAccountNumberChange: (value: string) => void;
  onOpeningBalanceChange: (value: string) => void;
  onCoaCodeChange: (value: string) => void;
}

export function CashBankAccountFormSection({
  isAllBranchesScope,
  effectiveBranchId,
  activeBranches,
  name,
  accountType,
  bankName,
  accountNumber,
  openingBalance,
  coaCode,
  onBranchChange,
  onNameChange,
  onAccountTypeChange,
  onBankNameChange,
  onAccountNumberChange,
  onOpeningBalanceChange,
  onCoaCodeChange,
}: CashBankAccountFormSectionProps) {
  return (
    <ErpFormSectionCard
      icon={Landmark}
      title="Account Details"
      description="Configure the account identity, bank institution details, and opening balance."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {isAllBranchesScope && activeBranches.length > 0 ? (
          <ErpFormField
            htmlFor="cb-branch-id"
            label="Target Branch"
            required
            className="sm:col-span-2"
          >
            <ErpSelect
              id="cb-branch-id"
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

        <ErpFormField htmlFor="cb-account-name" label="Account Name" required>
          <ErpInput
            id="cb-account-name"
            required
            maxLength={120}
            placeholder="e.g., BCA Branch Operational"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="cb-account-type" label="Account Type" required>
          <ErpSelect
            id="cb-account-type"
            value={accountType}
            onChange={(e) =>
              onAccountTypeChange(e.target.value as CashBankAccountType)
            }
          >
            <option value="BANK">Bank Account</option>
            <option value="CASH">Cash Register</option>
            <option value="XENDIT_CLEARING">Xendit Clearing</option>
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="cb-bank-name" label="Bank Institution">
          <ErpInput
            id="cb-bank-name"
            maxLength={100}
            placeholder="e.g., Bank Central Asia (optional)"
            value={bankName}
            onChange={(e) => onBankNameChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="cb-account-number" label="Account Number">
          <ErpInput
            id="cb-account-number"
            maxLength={60}
            mono
            placeholder="e.g., 1234567890 (optional)"
            value={accountNumber}
            onChange={(e) => onAccountNumberChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="cb-opening-bal" label="Opening Balance (IDR)">
          <ErpInput
            id="cb-opening-bal"
            type="number"
            min="0"
            step="1"
            mono
            value={openingBalance}
            onChange={(e) => onOpeningBalanceChange(e.target.value)}
            placeholder="0"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="cb-coa-code"
          label="COA Code Override"
          hint="Leave blank to link automatically to the default Cash/Bank COA."
        >
          <ErpInput
            id="cb-coa-code"
            maxLength={30}
            mono
            placeholder="e.g., 1110 (optional)"
            value={coaCode}
            onChange={(e) => onCoaCodeChange(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpFormSectionCard>
  );
}
