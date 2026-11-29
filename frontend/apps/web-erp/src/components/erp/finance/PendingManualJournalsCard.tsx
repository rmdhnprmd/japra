import type { PendingManualJournalApprovalDto } from "@japra/api-contract";
import { FinanceQueueCard } from "@/components/erp/finance/FinanceQueueCard";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PendingManualJournalsCardProps {
  items: PendingManualJournalApprovalDto[];
}

export function PendingManualJournalsCard({ items }: PendingManualJournalsCardProps) {
  return (
    <FinanceQueueCard
      title="Manual Journals Awaiting Approval"
      rows={items.map((p) => ({
        id: p.id,
        left: `${p.subject_reference} — ${p.subject_summary} (Maker: ${p.maker_name})`,
        right: `${formatIdr(p.amount)} · Tier ${p.tier_level} · ${formatEnumLabel(p.status)}`,
      }))}
    />
  );
}
