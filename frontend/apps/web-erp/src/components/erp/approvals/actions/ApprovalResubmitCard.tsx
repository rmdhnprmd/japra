"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Send } from "lucide-react";
import { useState } from "react";
import type { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpButton, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { resubmitApprovalItem } from "@/lib/workspace/workspaceClient";

interface ApprovalResubmitCardProps {
  item: ApprovalItemDto;
  isPending: boolean;
  runMutation: ReturnType<typeof useErpMutation>["runMutation"];
  onError: (data: unknown, fallback: string) => void;
  onCompleted: (notice: string) => Promise<void> | void;
}

export function ApprovalResubmitCard({
  item,
  isPending,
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
