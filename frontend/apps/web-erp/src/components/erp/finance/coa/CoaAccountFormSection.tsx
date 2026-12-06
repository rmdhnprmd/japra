"use client";

import type { CoaAccountType } from "@japra/api-contract";
import { BookOpen } from "lucide-react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";

const COA_ACCOUNT_TYPES: Array<{ value: CoaAccountType; label: string }> = [
  { value: "ASSET", label: "Asset" },
  { value: "LIABILITY", label: "Liability" },
  { value: "EQUITY", label: "Equity" },
  { value: "REVENUE", label: "Revenue" },
  { value: "COGS", label: "COGS" },
  { value: "EXPENSE", label: "Expense" },
];

interface CoaAccountFormSectionProps {
  code: string;
  name: string;
  accountType: CoaAccountType;
  branchScoped: boolean;
  isClearing: boolean;
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  activeBranches: ActiveModuleBranch[];
  onCodeChange: (value: string) => void;
  onNameChange: (value: string) => void;
  onAccountTypeChange: (value: CoaAccountType) => void;
  onBranchScopedChange: (value: boolean) => void;
  onBranchIdChange: (value: string) => void;
  onIsClearingChange: (value: boolean) => void;
}

export function CoaAccountFormSection({
  code,
  name,
  accountType,
  branchScoped,
  isClearing,
  isAllBranchesScope,
  effectiveBranchId,
  activeBranches,
  onCodeChange,
  onNameChange,
  onAccountTypeChange,
  onBranchScopedChange,
  onBranchIdChange,
  onIsClearingChange,
}: CoaAccountFormSectionProps) {
  return (
    <ErpFormSectionCard
      icon={BookOpen}
      title="Account Configuration"
      description="Define the account code, classification, branch scope, and consolidation behavior."
    >
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ErpFormField
          htmlFor="coa-code"
          label="Account Code"
          required
          hint="Up to 30 characters (e.g. 1101 or 1101-BR01)."
        >
          <ErpInput
            id="coa-code"
            required
            maxLength={30}
            mono
            placeholder="e.g., 1101-BR01"
            value={code}
            onChange={(e) => onCodeChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="coa-name" label="Account Name" required>
          <ErpInput
            id="coa-name"
            required
            maxLength={150}
            placeholder="e.g., Petty Cash — Branch 01"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="coa-type" label="Account Type" required>
          <ErpSelect
            id="coa-type"
            value={accountType}
            onChange={(e) =>
              onAccountTypeChange(e.target.value as CoaAccountType)
            }
          >
            {COA_ACCOUNT_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <div className="flex items-end">
          <ErpCheckboxField
            id="coa-branch-scoped"
            name="branch_scoped"
            boxed
            checked={branchScoped}
            onChange={(e) => onBranchScopedChange(e.target.checked)}
            label="Scope to Specific Branch"
            labelClassName="w-full"
          />
        </div>

        {branchScoped && isAllBranchesScope && activeBranches.length > 0 ? (
          <ErpFormField
            htmlFor="coa-branch-id"
            label="Target Branch"
            required
            className="sm:col-span-2"
          >
            <ErpSelect
              id="coa-branch-id"
              required
              value={effectiveBranchId}
              onChange={(e) => onBranchIdChange(e.target.value)}
            >
              {activeBranches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name} ({branch.code})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}

        <ErpCheckboxField
          id="coa-is-clearing"
          name="is_interbranch_clearing"
          boxed
          checked={isClearing}
          onChange={(e) => onIsClearingChange(e.target.checked)}
          label="Inter-Branch Clearing Account (Auto-eliminated in Consolidated Reports)"
          labelClassName="sm:col-span-2"
        />
      </div>
    </ErpFormSectionCard>
  );
}
