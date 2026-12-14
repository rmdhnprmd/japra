"use client";

import type { ApprovalItemDto, ApprovalTabKey } from "@japra/api-contract";
import { Lock } from "lucide-react";
import { useOptionalWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { ErpCheckbox } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  APPROVAL_STATUS_TONE,
  resolveApprovalCompanyAvatar,
} from "../approvalDisplayUtils";
import {
  ApprovalContextBadges,
  ApprovalCounterpartyMeta,
  resolveApprovalRowMeta,
} from "./ApprovalInboxBadges";

interface ApprovalsTableRowProps {
  item: ApprovalItemDto;
  activeTab: ApprovalTabKey;
  showBulkSelect: boolean;
  selected: boolean;
  onToggleSelect: (checked: boolean) => void;
  actions: ErpRowActionItem[];
}

export function ApprovalsTableRow({
  item,
  activeTab,
  showBulkSelect,
  selected,
  onToggleSelect,
  actions,
}: ApprovalsTableRowProps) {
  const {
    actionable,
    documentDisplay,
    counterparty,
    partyPicName,
    hasPartyMeta,
    submittedLabel,
    decidedLabel,
    dueLabel,
    showDecided,
  } = resolveApprovalRowMeta(item, activeTab);
  const workspace = useOptionalWorkspaceContext();
  const isExternalParty = counterparty.kind === "CUSTOMER" || counterparty.kind === "SUPPLIER";
  const isInternalParty = counterparty.kind === "INTERNAL";
  const internalAvatar = isInternalParty
    ? resolveApprovalCompanyAvatar(item.branch_id, counterparty.primary, workspace?.context)
    : null;
  const internalAvatarSrc = internalAvatar?.src ?? null;
  const internalAvatarName = internalAvatar?.name ?? counterparty.primary;

  const submitterSubtitle = [
    submittedLabel,
    item.resubmit_count > 0 ? `Resubmit #${item.resubmit_count}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <tr className="hover:bg-surface-2/60">
      {showBulkSelect ? (
        <td className="px-3 py-3 text-center">
          {item.bulk_eligible ? (
            <ErpCheckbox
              checked={selected}
              onChange={(e) => onToggleSelect(e.target.checked)}
              aria-label={`Select ${documentDisplay.title}`}
            />
          ) : actionable ? (
            <span title={item.bulk_ineligible_reason ?? "Requires individual review"}>
              <Lock className="mx-auto size-3.5 text-muted" aria-hidden />
            </span>
          ) : (
            <span className="text-muted" aria-hidden="true">—</span>
          )}
        </td>
      ) : null}
      <td className="px-3 py-3" title={item.subject_summary || undefined}>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono font-semibold text-ink">{documentDisplay.title}</span>
          <ApprovalContextBadges branchCode={item.branch_code} tierLevel={item.tier_level} />
        </div>
        {documentDisplay.subtitle ? (
          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{documentDisplay.subtitle}</p>
        ) : null}
      </td>
      <td className="px-3 py-3">
        <ErpUserCell
          src={
            isExternalParty
              ? counterparty.avatarDataUrl
              : isInternalParty
                ? internalAvatarSrc
                : null
          }
          showAvatar={isExternalParty || isInternalParty}
          name={counterparty.primary}
          avatarName={isInternalParty ? internalAvatarName : undefined}
          title={partyPicName ? `${counterparty.primary} · ${partyPicName}` : counterparty.primary}
          className="max-w-[16rem]"
          subtitle={
            hasPartyMeta ? (
              <ApprovalCounterpartyMeta counterparty={counterparty} picName={partyPicName} />
            ) : undefined
          }
          subtitleClassName="mt-0.5 flex flex-wrap items-center gap-1.5 font-sans text-[10.5px] text-muted"
        />
      </td>
      <td className="px-3 py-3">
        <ErpUserCell
          src={item.maker_avatar_data_url}
          name={item.maker_name}
          title={item.maker_name}
          subtitle={submitterSubtitle || undefined}
          subtitleClassName={
            item.resubmit_count > 0 ? "font-mono text-[10px] text-warning" : "font-mono text-[10px] text-muted"
          }
        />
      </td>
      <td className="px-3 py-3 text-right font-mono font-semibold text-ink">
        {formatIdr(item.amount)}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col gap-1">
          <ErpStatusBadge tone={APPROVAL_STATUS_TONE[item.status] ?? "surface"} className="w-fit px-2">
            {formatEnumLabel(item.status)}
          </ErpStatusBadge>
          {item.rule_code ? (
            <span className="text-[10.5px] text-muted">{formatEnumLabel(item.rule_code)}</span>
          ) : null}
        </div>
      </td>
      <td className="px-3 py-3 text-[11px]">
        {showDecided ? (
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-ink">{decidedLabel ?? "—"}</span>
            {item.decided_by_name ? (
              <span className="line-clamp-1 text-[10.5px] text-muted">
                by {item.decided_by_name}
              </span>
            ) : null}
          </div>
        ) : item.sla ? (
          <ErpSlaBadge sla={item.sla} showDueDate />
        ) : (
          <div className="font-mono">
            <p className={item.is_overdue ? "font-semibold text-danger" : "text-ink"}>
              {item.is_overdue ? "Overdue" : "On time"} · {item.cumulative_age_hours}h
            </p>
            <p className="text-[10.5px] text-muted">SLA: {dueLabel ?? "—"}</p>
          </div>
        )}
      </td>
      <td className="px-3 py-3 text-right">
        <ErpRowActionMenu
          ariaLabel={`Actions for ${item.subject_reference ?? formatEnumLabel(item.subject_type)}`}
          title="Approval actions"
          items={actions}
        />
      </td>
    </tr>
  );
}
