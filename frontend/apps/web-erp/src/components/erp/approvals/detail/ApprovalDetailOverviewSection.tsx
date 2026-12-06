"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Building2, Clock, FileCheck2, Shield } from "lucide-react";
import { useOptionalWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  APPROVAL_COUNTERPARTY_TONE,
  formatApprovalSlaStatus,
  resolveApprovalCompanyAvatar,
  resolveApprovalCounterparty,
} from "@/components/erp/approvals/approvalDisplayUtils";
import { ApprovalSummaryCard } from "@/components/erp/approvals/detail/ApprovalSummaryCard";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { formatSlaTimestamp } from "@/components/erp/shared/sla/slaUtils";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface ApprovalDetailOverviewSectionProps {
  item: ApprovalItemDto;
}

export function ApprovalDetailOverviewSection({ item }: ApprovalDetailOverviewSectionProps) {
  const workspace = useOptionalWorkspaceContext();
  const counterparty = resolveApprovalCounterparty(item);
  const reference = item.subject_reference ?? item.id.slice(0, 8);
  const isInternal = counterparty.kind === "INTERNAL";
  const internalAvatar = isInternal
    ? resolveApprovalCompanyAvatar(item.branch_id, counterparty.primary, workspace?.context)
    : null;

  const identityName = isInternal ? (internalAvatar?.name ?? counterparty.primary) : counterparty.primary;
  const identityAvatarSrc = isInternal
    ? (internalAvatar?.src ?? null)
    : (counterparty.avatarDataUrl ?? null);

  const branchLabel = item.branch_code
    ? `${item.branch_code}${item.branch_name ? ` · ${item.branch_name}` : ""}`
    : (item.branch_name ?? "HQ");

  const dueLabel =
    formatSlaTimestamp(item.sla_due_at, item.branch_timezone) ?? formatDateTimeId(item.sla_due_at);

  return (
    <section aria-label="Approval overview" className="py-7 first:pt-0 last:pb-0">
      <ErpDetailIdentityHeader
        name={identityName}
        code={reference}
        codeLabel="document reference"
        avatarSrc={identityAvatarSrc}
        badges={
          counterparty.label ? (
            <ErpStatusBadge tone={APPROVAL_COUNTERPARTY_TONE[counterparty.kind]}>
              {counterparty.label}
            </ErpStatusBadge>
          ) : isInternal ? (
            <ErpStatusBadge tone="surface">Internal</ErpStatusBadge>
          ) : null
        }
        aside={
          counterparty.picName ? (
            <div className="text-right">
              <p className="text-[11px] font-medium text-muted">PIC</p>
              <p className="mt-0.5 text-xs font-medium text-ink">{counterparty.picName}</p>
            </div>
          ) : null
        }
      />

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField icon={Building2} label="Submitter & Branch">
          <div className="flex items-center gap-2">
            <ErpUserAvatar
              src={item.maker_avatar_data_url}
              name={item.maker_name}
              size="xs"
            />
            <span className="truncate font-medium text-ink">{item.maker_name}</span>
          </div>
          <p className="mt-0.5 text-xs font-normal text-muted">{branchLabel}</p>
        </ErpDetailField>

        <ErpDetailField icon={Shield} label="Approval Rule">
          <p className="font-medium text-ink">
            {item.rule_code ? formatEnumLabel(item.rule_code) : "Standard Workflow"}
          </p>
          <p className="mt-0.5 text-xs font-normal text-muted">
            {item.resubmit_count > 0 ? `Resubmit #${item.resubmit_count}` : "Initial submission"}
          </p>
        </ErpDetailField>

        <ErpDetailField icon={Clock} label="Age & SLA Target">
          <p
            className={cn(
              "font-mono text-[13px] font-medium tabular-nums",
              item.is_overdue ? "text-danger" : "text-ink",
            )}
          >
            {formatApprovalSlaStatus(item)}
          </p>
          <p className="mt-0.5 font-mono text-xs font-normal tabular-nums text-muted">
            Due: {dueLabel}
          </p>
        </ErpDetailField>

        <ErpDetailField icon={FileCheck2} label="Document Scope">
          <p className="font-medium text-ink">{formatEnumLabel(item.subject_type)}</p>
          <p className="mt-0.5 font-mono text-xs font-normal tabular-nums text-muted">
            Tier {item.tier_level} · Version v{item.version}
          </p>
        </ErpDetailField>
      </ErpDetailFieldGrid>

      <div className="mt-6 empty:hidden">
        <ApprovalSummaryCard item={item} hideSummaryGrid variant="sheet" />
      </div>
    </section>
  );
}
