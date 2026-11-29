import type { DashboardSummaryDto } from "@japra/api-contract";
import { ExecutivePeopleStrip } from "./ExecutivePeopleStrip";
import { ExecutiveSecondaryBentoRow } from "./ExecutiveSecondaryBentoRow";
import { ExecutiveTopBentoRow } from "./ExecutiveTopBentoRow";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

export function ExecutiveDashboardView({ summary }: { summary: ExecutiveSummary }) {
  return (
    <div className="space-y-5">
      <ExecutiveTopBentoRow summary={summary} />
      <ExecutiveSecondaryBentoRow summary={summary} />
      <ExecutivePeopleStrip summary={summary} />
    </div>
  );
}
