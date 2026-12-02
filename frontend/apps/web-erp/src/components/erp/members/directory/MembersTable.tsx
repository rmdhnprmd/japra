"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { MemberTableRow } from "./MemberTableRow";

interface MembersTableProps {
  members: MemberSummaryDto[];
  loading: boolean;
  isPending: boolean;
  currentUserIsPrimaryTa: boolean;
  currentUserId: string | null;
  onRequestEditEmail: (member: MemberSummaryDto) => void;
  onRequestEditRoles: (member: MemberSummaryDto) => void;
  onRequestMove: (member: MemberSummaryDto) => void;
  onDeactivate: (member: MemberSummaryDto) => void;
}

export function MembersTable({
  members,
  loading,
  isPending,
  currentUserIsPrimaryTa,
  currentUserId,
  onRequestEditEmail,
  onRequestEditRoles,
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
            currentUserId={currentUserId}
            onRequestEditEmail={onRequestEditEmail}
            onRequestEditRoles={onRequestEditRoles}
            onRequestMove={onRequestMove}
            onDeactivate={onDeactivate}
          />
        ))
      )}
    </ErpTableShell>
  );
}
