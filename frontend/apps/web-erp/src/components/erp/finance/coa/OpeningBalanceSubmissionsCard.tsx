import type { OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { ErpQueueCard } from "@/components/erp/shared/ui/ErpQueueCard";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceSubmissionsCardProps {
  submissions: OpeningBalanceSubmissionDto[];
}

export function OpeningBalanceSubmissionsCard({
  submissions,
}: OpeningBalanceSubmissionsCardProps) {
  return (
    <ErpQueueCard
      title="Recent Opening Balance Submissions"
      rows={submissions.map((s) => ({
        id: s.id,
        href: `/approvals/${s.id}`,
        left: `${s.subject_summary} · ${s.branch_name}`,
        right: (
          <>
            {formatIdr(s.amount)} · <strong>{formatEnumLabel(s.status)}</strong>
          </>
        ),
      }))}
    />
  );
}
