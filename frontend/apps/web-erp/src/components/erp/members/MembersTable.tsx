"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ErpTableShell";
import { MemberTableRow } from "./MemberTableRow";

interface MembersTableProps {
  members: MemberSummaryDto[];
  loading: boolean;
  isPending: boolean;
  currentUserIsPrimaryTa: boolean;
  onRequestEditEmail: (member: MemberSummaryDto) => void;
  onRequestMove: (member: MemberSummaryDto) => void;
  onDeactivate: (member: MemberSummaryDto) => void;
}

export function MembersTable({
  members,
  loading,
  isPending,
  currentUserIsPrimaryTa,
  onRequestEditEmail,
  onRequestMove,
  onDeactivate,
}: MembersTableProps) {
  return (
    <ErpTableShell
      head={
        <tr>
          <th className="px-4 py-3">Member</th>
          <th className="px-4 py-3">Branch</th>
          <th className="px-4 py-3">Roles &amp; SoD</th>
          <th className="px-4 py-3">Guard Status</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {loading ? (
        <ErpTableEmptyRow colSpan={5} message="Loading members..." />
      ) : (
        members.map((member) => (
          <MemberTableRow
            key={member.id}
            member={member}
            isPending={isPending}
            currentUserIsPrimaryTa={currentUserIsPrimaryTa}
            onRequestEditEmail={onRequestEditEmail}
            onRequestMove={onRequestMove}
            onDeactivate={onDeactivate}
          />
        ))
      )}
    </ErpTableShell>
  );
}
