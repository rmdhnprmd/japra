"use client";

import type { BulkApproveResultDto, StructuredBlockPayload } from "@japra/api-contract";
import { ExternalLink } from "lucide-react";
import { BulkApproveSummary } from "@/components/erp/approvals/actions/BulkApproveSummary";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApprovalsBannersProps {
  blockPayload: StructuredBlockPayload | null;
  onDismissBlock: () => void;
  errorMessage: string | null;
  notice: string | null;
  devAuditorToken: string | null;
  bulkSummary: BulkApproveResultDto | null;
  subscriptionReadOnly: boolean;
}

export function ApprovalsBanners({
  blockPayload,
  onDismissBlock,
  errorMessage,
  notice,
  devAuditorToken,
  bulkSummary,
  subscriptionReadOnly,
}: ApprovalsBannersProps) {
  return (
    <>
      <ErpFeedbackAlerts
        blockPayload={blockPayload}
        onDismissBlock={onDismissBlock}
        errorMessage={errorMessage}
        notice={notice}
      />

      {devAuditorToken ? (
        <ErpCallout
          tone="accent"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <p className="font-semibold">
              Owner Payroll Awaiting External Auditor Authorization (One-Time 256-bit Link)
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              /auditor-oversight/{devAuditorToken}
            </p>
          </div>
          <ErpLinkButton
            href={`/auditor-oversight/${devAuditorToken}`}
            target="_blank"
            rel="noopener noreferrer"
            variant="primary"
            size="sm"
            rounded="lg"
            className="min-h-0"
          >
            <span>Open Auditor Link</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </ErpLinkButton>
        </ErpCallout>
      ) : null}

      {bulkSummary ? <BulkApproveSummary summary={bulkSummary} /> : null}

      {subscriptionReadOnly ? (
        <ErpCallout tone="warning">
          <strong>Suspended (Read-Only):</strong> Approval is disabled and SLA timers are paused. Reject and
          Request Changes remain available to clear the queue.
        </ErpCallout>
      ) : null}
    </>
  );
}
