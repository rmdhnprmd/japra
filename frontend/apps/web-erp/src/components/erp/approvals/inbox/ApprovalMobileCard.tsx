"use client";

import type { ApprovalItemDto } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpDocumentCardFooter } from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  APPROVAL_STATUS_TONE,
  formatApprovalSlaStatus,
  isApprovalQueueStatus,
} from "../approvalDisplayUtils";

interface ApprovalMobileCardProps {
  item: ApprovalItemDto;
  selected: boolean;
  onToggleSelect: (checked: boolean) => void;
  actions: ErpRowActionItem[];
}

/**
 * Compact mobile card representation for a single approval queue item.
 */
export function ApprovalMobileCard({
  item,
  selected,
  onToggleSelect,
  actions,
}: ApprovalMobileCardProps) {
  const actionable = isApprovalQueueStatus(item.status);
  const metaParts = [
    item.maker_name,
    item.resubmit_count > 0 ? `Resubmit #${item.resubmit_count}` : null,
    item.rule_code ? formatEnumLabel(item.rule_code) : null,
  ].filter(Boolean);

  const slaLabel = formatApprovalSlaStatus(item);

  return (
    <ErpDocumentCard
      documentNumber={item.subject_reference ?? formatEnumLabel(item.subject_type)}
      badges={
        <>
          <ErpStatusBadge
            tone="surface"
            shape="rounded"
            className="border-transparent px-1.5 font-normal text-muted"
          >
            {item.branch_code ?? "HQ"}
          </ErpStatusBadge>
          <ErpStatusBadge
            tone="surface"
            shape="rounded"
            className="border-transparent px-1.5 font-normal text-muted"
          >
            Tier {item.tier_level}
          </ErpStatusBadge>
          <ErpStatusBadge tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"} className="px-2">
            {formatEnumLabel(item.status)}
          </ErpStatusBadge>
        </>
      }
      subtitle={<span className="line-clamp-2">{item.subject_summary}</span>}
      meta={metaParts.join(" · ")}
      totalAmount={formatIdr(item.amount)}
      breakdown={
        <span className={item.is_overdue && actionable ? "font-semibold text-danger" : undefined}>
          {slaLabel}
        </span>
      }
      footer={
        <ErpDocumentCardFooter
          className="pt-3.5"
          left={
            item.bulk_eligible ? (
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-ink">
                <ErpCheckbox
                  checked={selected}
                  onChange={(e) => onToggleSelect(e.target.checked)}
                  aria-label={`Select ${item.subject_reference ?? formatEnumLabel(item.subject_type)}`}
                />
                <span>Select for bulk</span>
              </label>
            ) : actionable ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
                <span className="line-clamp-1">
                  {item.bulk_ineligible_reason ?? "Requires individual review"}
                </span>
              </span>
            ) : (
              <span className="font-mono text-[10.5px] text-muted">
                SLA: {formatDateTimeId(item.sla_due_at)}
              </span>
            )
          }
          right={
            <ErpRowActionMenu
              ariaLabel={`Actions for ${item.subject_reference ?? formatEnumLabel(item.subject_type)}`}
              title="Approval actions"
              items={actions}
            />
          }
        />
      }
    />
  );
}
