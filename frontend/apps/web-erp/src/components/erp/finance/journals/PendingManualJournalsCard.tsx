import type { PendingManualJournalApprovalDto } from "@japra/api-contract";
import { ErpQueueCard } from "@/components/erp/shared/ui/ErpQueueCard";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PendingManualJournalsCardProps {
  items: PendingManualJournalApprovalDto[];
}

export function PendingManualJournalsCard({ items }: PendingManualJournalsCardProps) {
  return (
    <ErpQueueCard
      title="Manual Journals Awaiting Approval"
      rows={items.map((p) => ({
        id: p.id,
        href: `/approvals/${p.id}`,
        left: `${p.subject_reference} — ${p.subject_summary} (Maker: ${p.maker_name})`,
        right: `${formatIdr(p.amount)} · Tier ${p.tier_level} · ${formatEnumLabel(p.status)}`,
      }))}
    />
  );
}
