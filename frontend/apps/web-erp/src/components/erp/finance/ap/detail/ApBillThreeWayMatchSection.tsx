"use client";

import type { ApBillDetailDto } from "@japra/api-contract";
import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatCompactSodPath } from "@/components/erp/finance/ap/apBillsUtils";
import { getApBillMatchMeta } from "@/components/erp/finance/shared/financeStatusTones";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";

interface ApBillThreeWayMatchSectionProps {
  bill: ApBillDetailDto;
  isSelfMaker: boolean;
  isPendingVerification: boolean;
  isPayable: boolean;
  canEscalateVerify: boolean;
  canRequestSettlement: boolean;
  submitting: boolean;
  onEscalateVerify: () => Promise<void>;
  onRequestSettlement: () => Promise<void>;
}

/**
 * Quiet Luxury 3-Way Match & 4-Path SoD governance section for Finance AP Bill detail.
 * Replaces nested comparison cards with a hairline-divided ledger strip and unboxed notes.
 */
export function ApBillThreeWayMatchSection({
  bill,
  isSelfMaker,
  isPendingVerification,
  isPayable,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  onEscalateVerify,
  onRequestSettlement,
}: ApBillThreeWayMatchSectionProps) {
  const match = getApBillMatchMeta(bill);
  const { three_way_match: tw } = bill;
  const hasMismatch = !tw.matched && Boolean(tw.mismatch_reason);
  const showMakerGuard = isSelfMaker && (isPendingVerification || isPayable);

  const metrics: Array<{
    label: string;
    value: string;
    muted?: boolean;
    danger?: boolean;
  }> = [
    {
      label: "PO Subtotal",
      value: tw.is_po_linked ? formatIdr(tw.po_subtotal) : "Direct Bill",
      muted: !tw.is_po_linked,
    },
    {
      label: "GRN Received",
      value: tw.is_po_linked ? formatIdr(tw.grn_received_subtotal) : "N/A",
      muted: !tw.is_po_linked,
    },
    {
      label: "Billed Subtotal",
      value: formatIdr(tw.bill_subtotal),
      danger: hasMismatch && tw.is_po_linked && tw.bill_subtotal !== tw.grn_received_subtotal,
    },
    {
      label: "Billed Tax (PPN)",
      value: formatIdr(tw.bill_tax),
    },
  ];

  return (
    <ErpSplitFormSection
      title="3-Way Match & 4-Path SoD Routing"
      description="Comparison of Purchase Order, Goods Received Note, and billed amounts prior to AP disbursement."
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <ErpStatusBadge tone={match.tone} mono={false}>
            {match.label}
          </ErpStatusBadge>
          <ErpStatusBadge
            tone="neutral"
            shape="rounded"
            mono={false}
            title={formatSodPathLabel(bill.sod_path)}
            className="text-muted"
          >
            {formatCompactSodPath(bill.sod_path)}
          </ErpStatusBadge>
        </div>
      }
    >
      <dl className="grid grid-cols-2 border-y border-line sm:grid-cols-4 sm:divide-x sm:divide-line">
        {metrics.map((metric, idx) => (
          <div
            key={metric.label}
            className={cn(
              "py-4",
              idx % 2 === 1 ? "border-l border-line pl-4 sm:border-l-0 sm:pl-5" : "pr-4 sm:pr-5",
              idx >= 2 && "border-t border-line sm:border-t-0",
              idx > 0 && "sm:pl-5",
              idx === 0 && "sm:pl-0",
              idx === metrics.length - 1 && "sm:pr-0",
            )}
          >
            <dt className="text-[11.5px] font-medium text-muted">{metric.label}</dt>
            <dd
              className={cn(
                "mt-1.5 font-mono text-[15px] font-semibold tracking-tight tabular-nums",
                metric.muted
                  ? "font-normal text-muted"
                  : metric.danger
                    ? "text-danger"
                    : "text-ink",
              )}
            >
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 space-y-4">
        {hasMismatch && tw.mismatch_reason ? (
          <ErpGovernanceNote
            icon={AlertTriangle}
            tone="danger"
            title="3-Way Match Variance Detected"
          >
            {tw.mismatch_reason}
          </ErpGovernanceNote>
        ) : null}

        {showMakerGuard ? (
          <ErpGovernanceNote
            icon={ShieldAlert}
            tone="warning"
            title="Maker-Checker Segregation of Duties"
            aside={
              isPendingVerification && canEscalateVerify ? (
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  rounded="lg"
                  disabled={submitting}
                  onClick={() => void onEscalateVerify()}
                  className="gap-1.5"
                >
                  <ShieldAlert className="size-3.5" aria-hidden />
                  <span>Escalate Verify (TA)</span>
                </ErpButton>
              ) : isPayable && canRequestSettlement ? (
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  rounded="lg"
                  disabled={submitting}
                  onClick={() => void onRequestSettlement()}
                  className="gap-1.5"
                >
                  <ShieldAlert className="size-3.5" aria-hidden />
                  <span>Request TA Settlement</span>
                </ErpButton>
              ) : undefined
            }
          >
            You created this supplier bill, so direct{" "}
            {isPendingVerification ? "3-way verification" : "AP disbursement"} is blocked under
            SoD policy.
          </ErpGovernanceNote>
        ) : null}

        <ErpGovernanceNote
          icon={ShieldCheck}
          tone="accent"
          title="Resolved Approval Tier"
        >
          {formatSodPathLabel(bill.sod_path)}
        </ErpGovernanceNote>
      </div>
    </ErpSplitFormSection>
  );
}
