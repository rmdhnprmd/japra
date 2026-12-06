"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { AlertTriangle, Send } from "lucide-react";
import { useState } from "react";
import type { ApprovalDetailVariant } from "@/components/erp/approvals/detail/ApprovalSubjectLayout";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpButton, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { resubmitApprovalItem } from "@/lib/workspace/workspaceClient";

interface ApprovalResubmitCardProps {
  item: ApprovalItemDto;
  isPending: boolean;
  variant?: ApprovalDetailVariant;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  onError: (data: unknown, fallback: string) => void;
  onCompleted: (notice: string) => Promise<void> | void;
}

export function ApprovalResubmitCard({
  item,
  isPending,
  variant = "card",
  runMutation,
  onError,
  onCompleted,
}: ApprovalResubmitCardProps) {
  const [resubmitNotes, setResubmitNotes] = useState("");

  function handleResubmit() {
    void runMutation(
      () =>
        resubmitApprovalItem(item.id, {
          version: item.version,
          resubmit_notes: resubmitNotes.trim() || "Document revised",
        }),
      {
        errorFallback: "Failed to resubmit the document.",
        onError: (res) => onError(res.data, "Failed to resubmit the document."),
        onSuccess: async (res) => {
          const nextItem = res.data.item;
          await onCompleted(
            nextItem?.rule_code === "APPROVAL_RESUBMIT_LIMIT_ESCALATED"
              ? "Second resubmission escalated automatically to the Tenant Admin (APPROVAL_RESUBMIT_LIMIT_ESCALATED)."
              : "Document resubmitted to the approval queue.",
          );
        },
      },
    );
  }

  if (variant === "sheet") {
    return (
      <div className="space-y-3.5">
        <div>
          <h3 className="text-[13px] font-semibold tracking-tight text-ink">
            Resubmit Document
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Attempt #{item.resubmit_count + 1} · Summarize the revisions made before sending back to
            review.
          </p>
        </div>

        {item.resubmit_count >= 1 ? (
          <ErpGovernanceNote
            icon={AlertTriangle}
            tone="warning"
            title="Automatic Escalation"
          >
            A second resubmission escalates automatically to the Tenant Admin
            (APPROVAL_RESUBMIT_LIMIT_ESCALATED).
          </ErpGovernanceNote>
        ) : null}

        <div className="flex flex-wrap items-center gap-2.5">
          <ErpInput
            noMargin
            type="text"
            aria-label="Summary of document revisions"
            value={resubmitNotes}
            onChange={(e) => setResubmitNotes(e.target.value)}
            placeholder="Summary of document revisions..."
            className={`${ERP_SPLIT_INPUT_CLASS} mt-0 min-w-[180px] flex-1`}
          />
          <ErpButton
            rounded="xl"
            disabled={isPending}
            onClick={handleResubmit}
            className="h-10 shrink-0 px-4"
          >
            <Send className="size-3.5" aria-hidden />
            <span>Resubmit Now</span>
          </ErpButton>
        </div>
      </div>
    );
  }

  return (
    <ErpCallout tone="accent" className="space-y-2.5 bg-surface-2 p-4">
      <p className="font-semibold text-ink">
        Resubmit Document (Attempt #{item.resubmit_count + 1})
      </p>
      {item.resubmit_count >= 1 ? (
        <p className="text-[11px] text-warning">
          Note: A second resubmission escalates automatically to the Tenant Admin
          (APPROVAL_RESUBMIT_LIMIT_ESCALATED).
        </p>
      ) : null}
      <ErpInput
        noMargin
        type="text"
        aria-label="Summary of document revisions"
        value={resubmitNotes}
        onChange={(e) => setResubmitNotes(e.target.value)}
        placeholder="Summary of document revisions..."
        className="border-line bg-surface"
      />
      <ErpButton
        disabled={isPending}
        onClick={handleResubmit}
        className="min-h-9 px-3.5"
      >
        <Send className="size-3.5" aria-hidden />
        <span>Resubmit Now</span>
      </ErpButton>
    </ErpCallout>
  );
}
