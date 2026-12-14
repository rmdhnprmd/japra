"use client";

import {
  COA_ACCOUNT_TYPE_META,
  COA_SCOPE_OPTIONS,
  type CoaAccountFormValues,
} from "@/components/erp/finance/coa/coaAccountFormUtils";
import { COA_ACCOUNT_TYPES } from "@/components/erp/finance/coa/coaUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitCollapsibleSection,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpBranchScopeField } from "@/components/erp/shared/forms/ErpBranchScopeField";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelectableChip,
  ErpSwitchField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import type {
  ActiveModuleBranch,
  EffectiveBranchInfo,
} from "@/components/erp/shared/utils/moduleBranchScope";
import { cn } from "@/lib/utils";

interface CoaAccountFormSectionProps {
  values: CoaAccountFormValues;
  disabled: boolean;
  isAllBranchesScope: boolean;
  effectiveBranchId: string;
  effectiveBranch: EffectiveBranchInfo | null;
  activeBranches: ActiveModuleBranch[];
  onBranchIdChange: (branchId: string) => void;
  onChange: (patch: Partial<CoaAccountFormValues>) => void;
  /** Prefix for field IDs to avoid collisions when mounted in an edit modal. */
  idPrefix?: string;
  canvasClassName?: string;
  sectionClassName?: string;
}

/**
 * Architectural form canvas for creating or editing a Chart of Accounts entry.
 */
export function CoaAccountFormSection({
  values,
  disabled,
  isAllBranchesScope,
  effectiveBranchId,
  effectiveBranch,
  activeBranches,
  onBranchIdChange,
  onChange,
  idPrefix = "coa",
  canvasClassName,
  sectionClassName,
}: CoaAccountFormSectionProps) {
  const typeMeta = COA_ACCOUNT_TYPE_META[values.accountType];

  const scopeHint = values.branchScoped
    ? "Isolated to a single branch; ideal for branch-specific petty cash, registers, or local expense tracking."
    : "Shared across all branches in this tenant so every operating unit posts to the same ledger code.";

  return (
    <ErpSplitFormCanvas className={canvasClassName}>
      <ErpSplitFormSection
        title="Account Classification & Identity"
        description="Choose the ledger classification, assign a unique account code, and name the account."
        className={sectionClassName}
      >
        <div className="space-y-5">
          <ErpFormField label="Account Type" required hint={typeMeta.hint}>
            <div
              role="group"
              aria-label="Account Type"
              className="mt-1.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3"
            >
              {COA_ACCOUNT_TYPES.map((item) => {
                const meta = COA_ACCOUNT_TYPE_META[item.value];
                const selected = values.accountType === item.value;
                return (
                  <ErpSelectableChip
                    key={item.value}
                    variant="tile"
                    selected={selected}
                    disabled={disabled}
                    onClick={() => onChange({ accountType: item.value })}
                    className={cn(
                      "flex-col items-stretch gap-1 px-3 py-2.5",
                      disabled && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-xs",
                          selected ? "font-semibold text-ink" : "font-medium",
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-muted">
                        {meta.codePrefix}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-normal text-muted">
                      {meta.statementLabel} ·{" "}
                      {meta.normalBalance === "DEBIT" ? "Dr" : "Cr"}
                    </span>
                  </ErpSelectableChip>
                );
              })}
            </div>
          </ErpFormField>

          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor={`${idPrefix}-code`}
              label="Account Code"
              required
              hint={`Up to 30 characters · Standard prefix ${typeMeta.codePrefix}.`}
            >
              <ErpInput
                id={`${idPrefix}-code`}
                name="code"
                required
                disabled={disabled}
                maxLength={30}
                mono
                placeholder={typeMeta.codePlaceholder}
                value={values.code}
                onChange={(e) => onChange({ code: e.target.value })}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor={`${idPrefix}-name`} label="Account Name" required>
              <ErpInput
                id={`${idPrefix}-name`}
                name="name"
                required
                disabled={disabled}
                maxLength={150}
                placeholder={typeMeta.namePlaceholder}
                value={values.name}
                onChange={(e) => onChange({ name: e.target.value })}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>
        </div>
      </ErpSplitFormSection>

      <ErpSplitFormSection
        title="Operating Scope"
        description="Decide whether this account is shared across all branches or isolated to a specific branch."
        className={sectionClassName}
      >
        <ErpFormField
          htmlFor={`${idPrefix}-scope`}
          label="Account Scope"
          required
          hint={scopeHint}
        >
          <ErpSegmentedControl
            id={`${idPrefix}-scope`}
            ariaLabel="Account Scope"
            options={COA_SCOPE_OPTIONS}
            value={values.branchScoped ? "branch" : "tenant"}
            onChange={(next) => onChange({ branchScoped: next === "branch" })}
            disabled={disabled}
          />
        </ErpFormField>
      </ErpSplitFormSection>

      <ErpSplitCollapsibleSection
        open={values.branchScoped}
        title="Branch Assignment"
        description="Assign the branch that owns this sub-account."
        contentClassName={sectionClassName}
      >
        <ErpBranchScopeField
          id={`${idPrefix}-branch-id`}
          variant="sheet"
          required={values.branchScoped}
          disabled={disabled}
          isAllBranchesScope={isAllBranchesScope}
          effectiveBranchId={effectiveBranchId}
          effectiveBranch={effectiveBranch}
          activeBranches={activeBranches}
          onChange={onBranchIdChange}
        />
      </ErpSplitCollapsibleSection>

      <ErpSplitFormSection
        title="Consolidation Governance"
        description="Configure how this account is treated during multi-branch financial consolidation."
        className={sectionClassName}
      >
        <ErpSwitchField
          id={`${idPrefix}-is-clearing`}
          label="Inter-Branch Clearing Account"
          description="Automatically eliminated in consolidated financial reports. Enable for internal due-to / due-from transfer accounts."
          checked={values.isClearing}
          onCheckedChange={(checked) => onChange({ isClearing: checked })}
          disabled={disabled}
        />
      </ErpSplitFormSection>
    </ErpSplitFormCanvas>
  );
}
