"use client";

import type { CoaAccountDto, CoaAccountType } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";
import type { UpdateCoaAccountPayload } from "@/lib/workspace/workspaceClient";

const ACCOUNT_TYPES: Array<[CoaAccountType, string]> = [
  ["ASSET", "Asset"], ["LIABILITY", "Liability"], ["EQUITY", "Equity"],
  ["REVENUE", "Revenue"], ["COGS", "COGS"], ["EXPENSE", "Expense"],
];

interface CoaEditModalProps {
  account: CoaAccountDto | null;
  activeBranches: ActiveModuleBranch[];
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSave: (accountId: string, payload: UpdateCoaAccountPayload) => Promise<boolean>;
}

export function CoaEditModal({
  account, activeBranches, submitting, errorMessage, onClose, onSave,
}: CoaEditModalProps) {
  const [prevAccount, setPrevAccount] = useState<CoaAccountDto | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<CoaAccountType>("ASSET");
  const [branchScoped, setBranchScoped] = useState(false);
  const [branchId, setBranchId] = useState("");
  const [isClearing, setIsClearing] = useState(false);

  if (account !== prevAccount) {
    setPrevAccount(account);
    if (account) {
      setCode(account.code);
      setName(account.name);
      setAccountType(account.account_type);
      setBranchScoped(Boolean(account.branch_id));
      setBranchId(account.branch_id ?? activeBranches[0]?.id ?? "");
      setIsClearing(account.is_interbranch_clearing);
    }
  }

  const isUsed = Boolean(account?.is_used);
  const locked = isUsed || submitting;
  const trimmedCode = code.trim();
  const trimmedName = name.trim();
  const canSubmit = isUsed
    ? Boolean(trimmedName)
    : Boolean(trimmedCode && trimmedName && (!branchScoped || branchId));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!account || !canSubmit) return;
    const payload: UpdateCoaAccountPayload = isUsed
      ? { name: trimmedName }
      : {
          code: trimmedCode,
          name: trimmedName,
          account_type: accountType,
          branch_id: branchScoped ? branchId || null : null,
          is_interbranch_clearing: isClearing,
        };
    if (await onSave(account.id, payload)) onClose();
  }

  return (
    <ErpModal
      open={Boolean(account)}
      onClose={onClose}
      ariaLabelledBy="edit-coa-modal-title"
      panelClassName="w-full max-w-xl"
    >
      <ErpModalFrame
        title={account ? `Edit COA [${account.code}]` : "Edit COA Account"}
        titleId="edit-coa-modal-title"
        subtitle={
          isUsed
            ? "Account has transaction history — only the account name can be edited."
            : "Update code, name, classification, branch scope, or clearing behavior."
        }
        onClose={onClose}
        closeDisabled={submitting}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <ErpModalError message={errorMessage} />
          {isUsed ? (
            <ErpCallout
              tone="warningSoft"
              size="sm"
              icon={<Lock className="mt-0.5 size-3.5 shrink-0 text-warning-ink" aria-hidden />}
            >
              This account has transaction history or linked records. Code, type, branch
              scope, and inter-branch clearing are locked to preserve ledger integrity.
            </ErpCallout>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="edit-coa-code" label="Account Code" required>
              <ErpInput
                id="edit-coa-code"
                required
                maxLength={30}
                mono
                disabled={locked}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </ErpFormField>
            <ErpFormField htmlFor="edit-coa-name" label="Account Name" required>
              <ErpInput
                id="edit-coa-name"
                required
                maxLength={150}
                disabled={submitting}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </ErpFormField>
            <ErpFormField htmlFor="edit-coa-type" label="Account Type" required>
              <ErpSelect
                id="edit-coa-type"
                disabled={locked}
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as CoaAccountType)}
              >
                {ACCOUNT_TYPES.map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </ErpSelect>
            </ErpFormField>
            <div className="flex items-end">
              <ErpCheckboxField
                id="edit-coa-branch-scoped"
                name="branch_scoped"
                boxed
                disabled={locked}
                checked={branchScoped}
                onChange={(e) => setBranchScoped(e.target.checked)}
                label="Scope to Specific Branch"
                labelClassName="w-full"
              />
            </div>
            {branchScoped && activeBranches.length > 0 ? (
              <ErpFormField htmlFor="edit-coa-branch-id" label="Target Branch" required className="sm:col-span-2">
                <ErpSelect
                  id="edit-coa-branch-id"
                  required
                  disabled={locked}
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                >
                  {activeBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                  ))}
                </ErpSelect>
              </ErpFormField>
            ) : null}
            <ErpCheckboxField
              id="edit-coa-clearing"
              name="is_interbranch_clearing"
              boxed
              disabled={locked}
              checked={isClearing}
              onChange={(e) => setIsClearing(e.target.checked)}
              label="Inter-Branch Clearing Account (Auto-eliminated in Consolidated Reports)"
              labelClassName="sm:col-span-2"
            />
          </div>

          <ErpModalFooter
            onCancel={onClose}
            submitting={submitting}
            submitDisabled={!canSubmit}
            submitLabel={submitting ? "Saving..." : "Save Changes"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
