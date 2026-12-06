"use client";

import type { ApprovalItemDto, ApprovalTabKey } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpDocumentCardFooter } from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpCheckboxField } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { APPROVAL_STATUS_TONE, formatApprovalSlaStatus } from "../approvalDisplayUtils";
import { ApprovalContextBadges, resolveApprovalRowMeta } from "./ApprovalInboxBadges";

interface ApprovalMobileCardProps {
  item: ApprovalItemDto;
  activeTab?: ApprovalTabKey;
  showBulkSelect?: boolean;
  selected: boolean;
  onToggleSelect: (checked: boolean) => void;
  actions: ErpRowActionItem[];
}

/**
 * Compact mobile card representation for a single approval queue item.
 */
export function ApprovalMobileCard({
  item,
  activeTab,
  showBulkSelect = true,
  selected,
  onToggleSelect,
  actions,
}: ApprovalMobileCardProps) {
  const {
    actionable,
    documentDisplay,
    counterparty,
    submittedLabel,
    decidedLabel,
    dueLabel,
    showDecided,
  } = resolveApprovalRowMeta(item, activeTab);
  const partyMeta =
    counterparty.kind === "INTERNAL"
      ? counterparty.label
        ? `${counterparty.primary} (${counterparty.label})`
        : counterparty.primary
      : counterparty.label
        ? `${counterparty.label}: ${counterparty.primary}`
        : counterparty.primary;
  const metaParts = [
    partyMeta,
    item.maker_name,
    submittedLabel,
    item.resubmit_count > 0 ? `Resubmit #${item.resubmit_count}` : null,
    item.rule_code ? formatEnumLabel(item.rule_code) : null,
  ].filter(Boolean);

  const slaLabel = formatApprovalSlaStatus(item);

  return (
    <ErpDocumentCard
      documentNumber={documentDisplay.title}
      badges={
        <>
          <ApprovalContextBadges branchCode={item.branch_code} tierLevel={item.tier_level} />
          <ErpStatusBadge tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"} className="px-2">
            {formatEnumLabel(item.status)}
          </ErpStatusBadge>
        </>
      }
      subtitle={
        documentDisplay.subtitle ? (
          <span className="line-clamp-1">{documentDisplay.subtitle}</span>
        ) : undefined
      }
      meta={metaParts.join(" · ")}
      totalAmount={formatIdr(item.amount)}
      breakdown={
        item.sla ? (
          <ErpSlaBadge sla={item.sla} />
        ) : (
          <span className={item.is_overdue && actionable ? "font-semibold text-danger" : undefined}>
            {slaLabel}
          </span>
        )
      }
      footer={
        <ErpDocumentCardFooter
          className="pt-3.5"
          left={
            showBulkSelect && item.bulk_eligible ? (
              <ErpCheckboxField
                checked={selected}
                onChange={(e) => onToggleSelect(e.target.checked)}
                aria-label={`Select ${item.subject_reference ?? formatEnumLabel(item.subject_type)}`}
                label="Select"
                labelClassName="inline-flex cursor-pointer text-[11px] font-medium"
              />
            ) : showBulkSelect && actionable ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
                <span className="line-clamp-1">
                  {item.bulk_ineligible_reason ?? "Requires individual review"}
                </span>
              </span>
            ) : showDecided ? (
              <span className="font-mono text-[10.5px] text-muted">
                Decided: {decidedLabel ?? "—"}
              </span>
            ) : (
              <span className="font-mono text-[10.5px] text-muted">
                SLA: {dueLabel ?? "—"}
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
