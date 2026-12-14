"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { Check, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CoaAccountFormSection } from "@/components/erp/finance/coa/CoaAccountFormSection";
import {
  buildUpdateCoaAccountPayload,
  canSubmitCoaEdit,
  COA_ACCOUNT_TYPE_META,
  coaAccountToFormValues,
  hasCoaAccountChanges,
  INITIAL_COA_ACCOUNT_FORM_VALUES,
  resolveCoaBranchLabel,
  type CoaAccountFormValues,
} from "@/components/erp/finance/coa/coaAccountFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpCodeBadge,
  ErpLockedCodeBadge,
  ErpModalDirtyStatus,
  ErpSheetModal,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";
import type { UpdateCoaAccountPayload } from "@/lib/workspace/workspaceClient";

const MODAL_CANVAS_CLASS = "px-5 py-6 sm:px-7 sm:py-6 lg:px-7 lg:py-6";
const MODAL_SECTION_CLASS = "py-5 first:pt-0 last:pb-0";

interface CoaEditModalProps {
  account: CoaAccountDto | null;
  open?: boolean;
  activeBranches: ActiveModuleBranch[];
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (
    accountId: string,
    payload: UpdateCoaAccountPayload,
  ) => Promise<boolean>;
}

/**
 * Quiet-luxury edit modal for Chart of Accounts records.
 * Reuses `CoaAccountFormSection` for unused accounts and switches to a focused
 * ledger-locked rename sheet when the account already has transaction history.
 */
export function CoaEditModal({
  account,
  open,
  activeBranches,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: CoaEditModalProps) {
  const isOpen = open ?? Boolean(account);
  const [values, setValues] = useState<CoaAccountFormValues>(
    INITIAL_COA_ACCOUNT_FORM_VALUES,
  );
  const [branchId, setBranchId] = useState("");
  const [prevAccount, setPrevAccount] = useState<CoaAccountDto | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (account !== prevAccount || isOpen !== prevOpen) {
    setPrevAccount(account);
    setPrevOpen(isOpen);
    if (isOpen && account) {
      setValues(coaAccountToFormValues(account));
      setBranchId(account.branch_id ?? activeBranches[0]?.id ?? "");
    }
  }

  function handlePatch(patch: Partial<CoaAccountFormValues>) {
    setValues((prev) => ({ ...prev, ...patch }));
    if (patch.branchScoped && !branchId) {
      setBranchId(account?.branch_id ?? activeBranches[0]?.id ?? "");
    }
  }

  const isUsed = Boolean(account?.is_used);
  const initialValues = account
    ? coaAccountToFormValues(account)
    : INITIAL_COA_ACCOUNT_FORM_VALUES;
  const initialBranchId = account?.branch_id ?? "";
  const canSubmit = canSubmitCoaEdit(values, branchId, isUsed);
  const isDirty = account
    ? hasCoaAccountChanges(values, initialValues, branchId, initialBranchId, isUsed)
    : false;

  const displayCode = (values.code.trim() || account?.code || "").trim();
  const typeMeta = COA_ACCOUNT_TYPE_META[account?.account_type ?? values.accountType];

  const lockedSummaryItems: ErpSheetSummaryItem[] = account
    ? [
        {
          label: "Classification",
          value: `${typeMeta.label} · ${typeMeta.normalBalance === "DEBIT" ? "Dr" : "Cr"}`,
        },
        {
          label: "Operating Scope",
          value: resolveCoaBranchLabel(account.branch_id, activeBranches),
        },
        {
          label: "Consolidation",
          value: account.is_interbranch_clearing
            ? "Inter-branch clearing"
            : "Standard posting",
          tone: account.is_interbranch_clearing ? "positive" : "muted",
        },
      ]
    : [];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!account || !canSubmit || !isDirty) return;
    const payload = buildUpdateCoaAccountPayload(values, branchId, isUsed);
    if (await onSave(account.id, payload)) {
      onClose();
    }
  }

  const titleBadge =
    account && (displayCode || !account.is_active) ? (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {isUsed ? (
          <ErpLockedCodeBadge
            code={account.code}
            title="Account code is locked because this account has transaction history"
          />
        ) : displayCode ? (
          <ErpCodeBadge code={displayCode} title="Account code" />
        ) : null}
        {!account.is_active ? (
          <ErpStatusBadge tone="neutral" mono={false}>
            Archived
          </ErpStatusBadge>
        ) : null}
      </span>
    ) : undefined;

  return (
    <ErpSheetModal
      open={isOpen}
      onClose={onClose}
      onExited={onExited}
      title={isUsed ? "Rename COA Account" : "Edit COA Account"}
      titleId="edit-coa-modal-title"
      titleBadge={titleBadge}
      subtitle={
        isUsed
          ? "This account has ledger activity — only the display name can be updated."
          : "Update classification, account identity, operating scope, or consolidation rules."
      }
      panelClassName={isUsed ? "w-full max-w-xl" : "w-full max-w-2xl"}
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!canSubmit || !isDirty}
      submitLabel={submitting ? "Saving Changes..." : "Save Changes"}
      submitIcon={<Check className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={canSubmit}
          isDirty={isDirty}
          incompleteLabel={
            isUsed ? "Account name is required" : "Complete all required fields"
          }
          dirtyLabel="Unsaved account changes"
          cleanLabel="No unsaved changes"
        />
      }
    >
      {isUsed ? (
        <ErpSplitFormCanvas className={MODAL_CANVAS_CLASS}>
          <section className={MODAL_SECTION_CLASS}>
            <ErpSheetSummaryStrip items={lockedSummaryItems} />
          </section>

          <ErpSplitFormSection
            title="Account Identity"
            description="Update the display name shown across journals, trial balances, and reports."
            className={MODAL_SECTION_CLASS}
          >
            <ErpFormField htmlFor="edit-coa-name" label="Account Name" required>
              <ErpInput
                id="edit-coa-name"
                name="name"
                required
                maxLength={150}
                disabled={submitting}
                value={values.name}
                onChange={(e) => handlePatch({ name: e.target.value })}
                placeholder={typeMeta.namePlaceholder}
                noMargin
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </ErpSplitFormSection>

          <section className={MODAL_SECTION_CLASS}>
            <ErpGovernanceNote
              icon={Lock}
              tone="warning"
              title="Ledger Integrity Lock"
            >
              Code, classification, branch scope, and inter-branch clearing are
              permanently locked because this account has transaction history or
              linked records.
            </ErpGovernanceNote>
          </section>
        </ErpSplitFormCanvas>
      ) : (
        <CoaAccountFormSection
          idPrefix="edit-coa"
          values={values}
          disabled={submitting}
          isAllBranchesScope={true}
          effectiveBranchId={branchId}
          effectiveBranch={null}
          activeBranches={activeBranches}
          onBranchIdChange={setBranchId}
          onChange={handlePatch}
          canvasClassName={MODAL_CANVAS_CLASS}
          sectionClassName={MODAL_SECTION_CLASS}
        />
      )}
    </ErpSheetModal>
  );
}
