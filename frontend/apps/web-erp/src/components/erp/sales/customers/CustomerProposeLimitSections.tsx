"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { ErpDetailSpecList } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";

interface CustomerProposeLimitExposureSectionProps {
  customer: CustomerDto;
  currentLimit: number;
  openArBalance: number;
  hasPendingProposal: boolean;
}

export function CustomerProposeLimitExposureSection({
  customer,
  currentLimit,
  openArBalance,
  hasPendingProposal,
}: CustomerProposeLimitExposureSectionProps) {
  return (
    <section className="pb-5">
      <ErpSheetSummaryStrip
        items={[
          {
            label: "Current Limit",
            value: formatIdr(currentLimit),
            mono: true,
          },
          {
            label: "Open AR Exposure",
            value: formatIdr(openArBalance),
            mono: true,
            tone: openArBalance > currentLimit ? "danger" : "default",
          },
        ]}
      />

      {hasPendingProposal ? (
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="warning"
          title="Pending Proposal"
          className="mt-4 border-t border-line pt-4"
        >
          A request for{" "}
          <span className="font-mono font-semibold tabular-nums text-ink">
            {formatIdr(customer.pending_credit_limit ?? 0)}
          </span>{" "}
          is awaiting review. Submitting a new amount replaces it.
        </ErpGovernanceNote>
      ) : null}
    </section>
  );
}

interface CustomerProposeLimitProjectionProps {
  projectedAvailable: number;
  projectedUtilizationPct: number;
  isBelowOpenAr: boolean;
}

export function CustomerProposeLimitProjection({
  projectedAvailable,
  projectedUtilizationPct,
  isBelowOpenAr,
}: CustomerProposeLimitProjectionProps) {
  const utilizationTone =
    projectedUtilizationPct >= 90
      ? "danger"
      : projectedUtilizationPct >= 70
        ? "warning"
        : "accent";

  return (
    <div className="mt-5 space-y-3 border-t border-line/70 pt-4">
      <ErpDetailSpecList
        rows={[
          {
            label: "Projected Available Credit",
            value: formatIdr(projectedAvailable),
            mono: true,
            tone: projectedAvailable < 0 ? "danger" : "positive",
          },
          {
            label: "Projected Utilization",
            value: `${projectedUtilizationPct}%`,
            mono: true,
            tone: projectedUtilizationPct >= 90 ? "danger" : "default",
          },
        ]}
      />
      <ErpProgressBar
        value={projectedUtilizationPct}
        height="xs"
        trackTone="line"
        tone={utilizationTone}
      />
      {isBelowOpenAr ? (
        <p className="text-[11.5px] leading-relaxed text-warning">
          Below current open AR exposure; new orders will require credit review
          until balance is settled.
        </p>
      ) : null}
    </div>
  );
}

export function CustomerProposeLimitApprovalNote() {
  return (
    <section className="pt-5">
      <ErpGovernanceNote
        icon={ShieldCheck}
        tone="accent"
        title="Approval Workflow"
      >
        Credit limit changes are routed to the Approval Inbox before taking
        effect.
      </ErpGovernanceNote>
    </section>
  );
}
