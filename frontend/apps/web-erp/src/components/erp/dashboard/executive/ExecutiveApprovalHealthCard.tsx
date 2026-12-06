import type { DashboardSummaryDto } from "@japra/api-contract";
import { ErpArcGauge } from "../widgets/ErpArcGauge";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

/**
 * Shared Executive Approval Health arc gauge card with SLA compliance calculation.
 */
export function ExecutiveApprovalHealthCard({ summary }: { summary: ExecutiveSummary }) {
  const totalSlaItems = summary.sla_compliance_matrix.reduce(
    (sum, row) => sum + row.total_items,
    0,
  );
  const overdueSlaItems = summary.sla_compliance_matrix.reduce(
    (sum, row) => sum + row.overdue_items,
    0,
  );
  const slaPct =
    totalSlaItems > 0
      ? Math.round(((totalSlaItems - overdueSlaItems) / totalSlaItems) * 100)
      : 100;

  return (
    <ErpArcGauge
      title="Approval Health"
      percentage={slaPct}
      emptyCaption={totalSlaItems === 0 ? "No active SLA items" : null}
      primaryStatLabel="Escalations"
      primaryStatValue={summary.kpis.escalation_queue_count}
      secondaryStatLabel="Overdue"
      secondaryStatValue={summary.kpis.escalation_overdue_count}
      secondaryAlert={summary.kpis.escalation_overdue_count > 0}
      pillText={`${summary.kpis.overdue_branches_count} overdue ${
        summary.kpis.overdue_branches_count === 1 ? "branch" : "branches"
      }`}
      href="/approvals"
      ctaLabel="View"
    />
  );
}
