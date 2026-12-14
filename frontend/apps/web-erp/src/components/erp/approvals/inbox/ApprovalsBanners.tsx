"use client";

import type { BulkApproveResultDto, StructuredBlockPayload } from "@japra/api-contract";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { BulkApproveSummary } from "@/components/erp/approvals/actions/BulkApproveSummary";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ApprovalsBannersProps {
  blockPayload: StructuredBlockPayload | null;
  onDismissBlock: () => void;
  errorMessage: string | null;
  onDismissError?: () => void;
  notice: string | null;
  onDismissNotice?: () => void;
  devAuditorToken: string | null;
  bulkSummary: BulkApproveResultDto | null;
  subscriptionReadOnly: boolean;
}

export function ApprovalsBanners({
  blockPayload,
  onDismissBlock,
  errorMessage,
  onDismissError,
  notice,
  onDismissNotice,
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
        onDismissError={onDismissError}
        notice={notice}
        onDismissNotice={onDismissNotice}
      />

      {devAuditorToken ? (
        <ErpBanner
          tone="accent"
          animate={false}
          icon={<ShieldCheck className="size-3.5" aria-hidden />}
          title="Owner Payroll Awaiting External Auditor Authorization"
          meta="One-Time 256-bit Link"
          actions={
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
          }
        >
          <span className="font-mono text-[11px] text-muted">
            /auditor-oversight/{devAuditorToken}
          </span>
        </ErpBanner>
      ) : null}

      {bulkSummary ? <BulkApproveSummary summary={bulkSummary} /> : null}

      {subscriptionReadOnly ? (
        <ErpBanner tone="warning" animate={false} title="Suspended (Read-Only)">
          Approval is disabled and SLA timers are paused. Reject and Request Changes remain
          available to clear the queue.
        </ErpBanner>
      ) : null}
    </>
  );
}
