import type { ApprovalItemDto } from "@japra/api-contract";
import { ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import type { ApprovalDetailVariant } from "./ApprovalSubjectLayout";

interface ApprovalSummaryCardProps {
  item: ApprovalItemDto;
  hideSummaryGrid?: boolean;
  variant?: ApprovalDetailVariant;
}

export function ApprovalSummaryCard({
  item,
  hideSummaryGrid = false,
  variant = "card",
}: ApprovalSummaryCardProps) {
  const showSodWarning = item.is_maker && !item.can_approve;
  const showAuditorLink = Boolean(
    item.auditor_oversight?.requires_auditor_oversight &&
      item.auditor_oversight?.dev_auditor_token,
  );

  if (variant === "sheet") {
    const showRuleLine = !hideSummaryGrid && Boolean(item.rule_code);
    if (hideSummaryGrid && !showSodWarning && !showAuditorLink) {
      return null;
    }

    return (
      <div className="space-y-4">
        {!hideSummaryGrid ? (
          <ErpSheetSummaryStrip
            items={[
              {
                label: "Submitted Amount",
                value: formatIdr(item.amount),
                mono: true,
              },
              {
                label: "Submitter & Branch",
                value: item.maker_name,
              },
              {
                label: "Branch · Age",
                value: `${item.branch_name || "HQ"} · ${item.cumulative_age_hours}h`,
              },
            ]}
          />
        ) : null}

        {showRuleLine && item.rule_code ? (
          <p className="text-[11.5px] text-muted">
            Policy rule:{" "}
            <span className="font-medium text-ink">{formatEnumLabel(item.rule_code)}</span>
          </p>
        ) : null}

        {showSodWarning ? (
          <ErpGovernanceNote
            icon={ShieldAlert}
            tone="warning"
            title="Segregation of Duties"
          >
            You submitted this document, so self-approval, rejection, and change requests are
            disabled under SoD policy.
          </ErpGovernanceNote>
        ) : null}

        {showAuditorLink && item.auditor_oversight?.dev_auditor_token ? (
          <ErpGovernanceNote
            icon={ShieldCheck}
            tone="accent"
            title="External Auditor Signature Link"
            aside={
              <Link
                href={`/auditor-oversight/${item.auditor_oversight.dev_auditor_token}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent transition hover:underline"
              >
                <span>Open Authorization</span>
                <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            }
          >
            Dev 256-bit one-time link ready for external auditor review.
          </ErpGovernanceNote>
        ) : null}
      </div>
    );
  }

  return (
    <>
      {!hideSummaryGrid ? (
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
          <div>
            <p className="text-[10.5px] text-muted">Amount</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-ink">
              {formatIdr(item.amount)}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-muted">Branch / Submitter</p>
            <p className="mt-0.5 font-medium text-ink">
              {item.branch_name} · {item.maker_name}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] text-muted">Cumulative Age</p>
            <p className="mt-0.5 font-mono text-ink">{item.cumulative_age_hours}h</p>
          </div>
          <div>
            <p className="text-[10.5px] text-muted">Status &amp; Rule</p>
            <p className="mt-0.5 text-ink">
              {formatEnumLabel(item.status)} {item.rule_code ? `(${formatEnumLabel(item.rule_code)})` : ""}
            </p>
          </div>
        </div>
      ) : null}

      {showSodWarning ? (
        <ErpCallout
          tone="warning"
          size="sm"
          icon={<ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          <span>
            You submitted this document, so self-approval, rejection, and change requests are
            disabled under SoD policy.
          </span>
        </ErpCallout>
      ) : null}

      {showAuditorLink && item.auditor_oversight?.dev_auditor_token ? (
        <ErpCallout tone="accent" size="sm">
          <p className="font-semibold">External Auditor Signature Link (Dev 256-bit Link)</p>
          <Link
            href={`/auditor-oversight/${item.auditor_oversight.dev_auditor_token}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 font-mono font-semibold text-accent underline"
          >
            <span>Open Auditor Authorization Page</span>
            <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </ErpCallout>
      ) : null}
    </>
  );
}
