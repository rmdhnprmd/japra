import type { OpeningBalanceSubmissionDto } from "@japra/api-contract";
import { FinanceQueueCard } from "@/components/erp/finance/FinanceQueueCard";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceSubmissionsCardProps {
  submissions: OpeningBalanceSubmissionDto[];
}

export function OpeningBalanceSubmissionsCard({
  submissions,
}: OpeningBalanceSubmissionsCardProps) {
  return (
    <FinanceQueueCard
      title="Recent Opening Balance Submissions"
      rows={submissions.map((s) => ({
        id: s.id,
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
