"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { ArrowRightLeft, Mail, ShieldCheck, UserMinus } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface MemberTableRowProps {
  member: MemberSummaryDto;
  isPending: boolean;
  currentUserIsPrimaryTa: boolean;
  currentUserId: string | null;
  onRequestEditEmail: (member: MemberSummaryDto) => void;
  onRequestEditRoles: (member: MemberSummaryDto) => void;
  onRequestMove: (member: MemberSummaryDto) => void;
  onDeactivate: (member: MemberSummaryDto) => void;
}

export function MemberTableRow({
  member,
  isPending,
  currentUserIsPrimaryTa,
  currentUserId,
  onRequestEditEmail,
  onRequestEditRoles,
  onRequestMove,
  onDeactivate,
}: MemberTableRowProps) {
  const isPrimaryTa = member.roles.some((r) => r.code === "TENANT_ADMIN");
  const isTa = isPrimaryTa || member.roles.some((r) => r.code === "CO_ADMIN");
  const canEditEmail = member.status !== "DEACTIVATED" && (!isPrimaryTa || currentUserIsPrimaryTa);
  // Primary TA roles are immutable here; self-edit is blocked to avoid accidental lockout.
  const canEditRoles =
    member.status !== "DEACTIVATED" && !isPrimaryTa && member.id !== currentUserId;
  const hasClaim = Number(member.open_shortage_claim_balance) > 0;

  const actionItems: ErpRowActionItem[] = [];
  if (canEditEmail) {
    actionItems.push({
      id: "edit-email",
      label: "Edit Email & Phone",
      icon: Mail,
      onSelect: () => onRequestEditEmail(member),
    });
  }
  if (canEditRoles) {
    actionItems.push({
      id: "edit-roles",
      label: "Edit Roles",
      icon: ShieldCheck,
      onSelect: () => onRequestEditRoles(member),
    });
  }
  if (!isTa && member.status === "ACTIVE") {
    actionItems.push(
      {
        id: "move",
        label: "Move",
        icon: ArrowRightLeft,
        onSelect: () => onRequestMove(member),
      },
      {
        id: "deactivate",
        label: "Deactivate",
        icon: UserMinus,
        tone: "danger",
        onSelect: () => onDeactivate(member),
      },
    );
  }

  return (
    <tr className="hover:bg-surface-2/40">
      <td className="px-4 py-3">
        <ErpUserCell
          src={member.avatar_data_url}
          name={member.full_name}
          showFallback={false}
          nameClassName="font-semibold"
          subtitle={
            <>
              <span className="block">
                {member.email ?? `Staff ID: ${member.staff_id ?? member.username}`}
              </span>
              {member.phone_number ? (
                <span className="block text-[10px] text-muted/85">{member.phone_number}</span>
              ) : null}
            </>
          }
        />
      </td>
      <td className="px-4 py-3">
        {member.branch ? (
          <div>
            <p className="font-medium text-ink">{member.branch.name}</p>
            <p className="font-mono text-[10px] text-muted">{member.branch.code}</p>
          </div>
        ) : (
          <span className="font-mono text-[10.5px] text-muted">All Branches (HQ)</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1">
          {member.roles.map((r) => (
            <ErpStatusBadge
              key={r.id}
              tone="neutral"
              shape="rounded"
              className="px-1.5 font-normal"
            >
              {r.name}
            </ErpStatusBadge>
          ))}
          {member.has_export_permission ? (
            <ErpStatusBadge tone="sky" shape="rounded" className="px-1.5 text-[9.5px] font-normal">
              Export
            </ErpStatusBadge>
          ) : null}
          {member.active_deputy ? (
            <ErpStatusBadge
              tone="lavender"
              shape="rounded"
              className="px-1.5 text-[9.5px] font-normal"
            >
              Deputy
            </ErpStatusBadge>
          ) : null}
        </div>
        {member.sod_evaluation.status !== "CLEAN" ? (
          <p className="mt-1 font-mono text-[10px] text-warning">
            SoD {formatEnumLabel(member.sod_evaluation.status)} (
            {member.sod_evaluation.conflicts.length})
          </p>
        ) : null}
      </td>
      <td className="px-4 py-3 font-mono text-[10.5px]">
        <ErpStatusBadge
          tone={resolveErpStatusTone(member.status)}
          className={
            member.status === "ACTIVE"
              ? "px-2 font-normal"
              : "border-transparent px-2 font-normal text-muted"
          }
        >
          {formatEnumLabel(member.status)}
        </ErpStatusBadge>
        {member.requires_signature ? (
          <p className={`mt-1 text-[10px] ${member.has_signature ? "text-positive" : "text-warning"}`}>
            {member.has_signature ? "Signature Saved" : "Signature Missing"}
          </p>
        ) : null}
        {member.has_open_pos_shift ? <p className="mt-1 text-warning">POS Shift Open</p> : null}
        {hasClaim ? (
          <p className="mt-1 text-danger">
            Shortage Claim: {formatIdr(Number(member.open_shortage_claim_balance))}
          </p>
        ) : null}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {actionItems.length > 0 ? (
          <ErpRowActionMenu
            ariaLabel={`Actions for ${member.full_name}`}
            menuLabel={`Actions for ${member.full_name}`}
            title="Member actions"
            disabled={isPending}
            items={actionItems}
          />
        ) : (
          <span className="font-mono text-[10px] text-muted">—</span>
        )}
      </td>
    </tr>
  );
}
