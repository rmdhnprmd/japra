"use client";

import { Send } from "lucide-react";
import {
  ErpModalDirtyStatus,
  ErpSheetModal,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { resolveSubmitBranchLabel } from "./submitApprovalConfig";
import { SubmitApprovalFormSections } from "./SubmitApprovalFormSections";
import { useSubmitApprovalForm } from "./useSubmitApprovalForm";

interface SubmitApprovalModalProps {
  open: boolean;
  selectedBranchId: string;
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSubmitted: () => Promise<void> | void;
}

export function SubmitApprovalModal({
  open,
  selectedBranchId,
  onClose,
  onBeforeSubmit,
  onError,
  onSubmitted,
}: SubmitApprovalModalProps) {
  const { context } = useWorkspaceContext();
  const branchLabel = resolveSubmitBranchLabel(context, selectedBranchId);

  const form = useSubmitApprovalForm({
    selectedBranchId,
    onBeforeSubmit,
    onError,
    onSubmitted,
  });

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={form.reset}
      title="Submit Document for Approval"
      titleId="submit-approval-modal-title"
      titleBadge={
        branchLabel ? (
          <ErpStatusBadge
            tone="neutral"
            mono={false}
            className="px-2 text-[10.5px] font-medium text-muted"
          >
            {branchLabel}
          </ErpStatusBadge>
        ) : undefined
      }
      subtitle="Route an operational or financial document into the multi-tier approval queue."
      panelClassName="w-full max-w-lg"
      errorMessage={form.formError}
      onSubmit={form.handleSubmit}
      submitting={form.isPending}
      submitDisabled={!form.isReady}
      submitLabel={form.isPending ? "Submitting..." : "Submit to Inbox"}
      submitIcon={<Send className="size-3.5" aria-hidden />}
      footerLeading={
        <ErpModalDirtyStatus
          canSubmit={form.isReady}
          isDirty={form.isReady}
          incompleteLabel="Enter a valid amount and summary"
          dirtyLabel="Ready to route to inbox"
          cleanLabel="Ready to route to inbox"
        />
      }
    >
      <SubmitApprovalFormSections
        subjectType={form.subjectType}
        onSubjectTypeChange={form.setSubjectType}
        reference={form.reference}
        onReferenceChange={form.setReference}
        amount={form.amount}
        onAmountChange={form.setAmount}
        summary={form.summary}
        onSummaryChange={form.setSummary}
        subjectMeta={form.subjectMeta}
        parsedAmount={form.parsedAmount}
        isAmountValid={form.isAmountValid}
        submitting={form.isPending}
      />
    </ErpSheetModal>
  );
}
