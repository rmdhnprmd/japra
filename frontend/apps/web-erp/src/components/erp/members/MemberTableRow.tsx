"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { ArrowRightLeft, Mail, UserMinus } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface MemberTableRowProps {
  member: MemberSummaryDto;
  isPending: boolean;
  currentUserIsPrimaryTa: boolean;
  onRequestEditEmail: (member: MemberSummaryDto) => void;
  onRequestMove: (member: MemberSummaryDto) => void;
  onDeactivate: (member: MemberSummaryDto) => void;
}

export function MemberTableRow({
  member,
  isPending,
  currentUserIsPrimaryTa,
  onRequestEditEmail,
  onRequestMove,
  onDeactivate,
}: MemberTableRowProps) {
  const isPrimaryTa = member.roles.some((r) => r.code === "TENANT_ADMIN");
  const isTa = isPrimaryTa || member.roles.some((r) => r.code === "CO_ADMIN");
  const canEditEmail = member.status !== "DEACTIVATED" && (!isPrimaryTa || currentUserIsPrimaryTa);
  const hasClaim = Number(member.open_shortage_claim_balance) > 0;

  return (
    <tr className="hover:bg-surface-2/40">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          {member.avatar_data_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={member.avatar_data_url}
              alt={member.full_name}
              className="size-8 shrink-0 rounded-full border border-line object-cover"
            />
          ) : null}
          <div>
            <p className="font-semibold text-ink">{member.full_name}</p>
            <p className="font-mono text-[10.5px] text-muted">
              {member.email ?? `Staff ID: ${member.staff_id ?? member.username}`}
            </p>
          </div>
        </div>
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
          tone={member.status === "ACTIVE" ? "mint" : "neutral"}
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
      <td className="px-4 py-3 text-right">
        {canEditEmail || (!isTa && member.status === "ACTIVE") ? (
          <div className="inline-flex items-center gap-1.5">
            {canEditEmail ? (
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => onRequestEditEmail(member)}
                className="border-line px-2.5 text-[11px]"
              >
                <Mail className="size-3" aria-hidden />
                <span>Edit Email</span>
              </ErpButton>
            ) : null}
            {!isTa && member.status === "ACTIVE" ? (
              <>
                <ErpButton
                  variant="secondary"
                  size="sm"
                  disabled={isPending}
                  onClick={() => onRequestMove(member)}
                  className="border-line px-2.5 text-[11px]"
                >
                  <ArrowRightLeft className="size-3" aria-hidden />
                  <span>Move</span>
                </ErpButton>
                <ErpButton
                  variant="danger"
                  size="sm"
                  disabled={isPending}
                  onClick={() => onDeactivate(member)}
                  className="px-2.5 text-[11px] font-medium"
                >
                  <UserMinus className="size-3" aria-hidden />
                  <span>Deactivate</span>
                </ErpButton>
              </>
            ) : null}
          </div>
        ) : (
          <span className="font-mono text-[10px] text-muted">—</span>
        )}
      </td>
    </tr>
  );
}
