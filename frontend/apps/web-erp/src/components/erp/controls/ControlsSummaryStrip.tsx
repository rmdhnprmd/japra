import type { ControlsOverviewDto } from "@japra/api-contract";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface ControlsSummaryStripProps {
  data: ControlsOverviewDto;
}

export function ControlsSummaryStrip({ data }: ControlsSummaryStripProps) {
  const cards = [
    {
      label: "SoD Profile",
      value: formatEnumLabel(data.tenant.sod_profile),
      sub: `${data.tenant.entity_type} entity`,
    },
    {
      label: "Multi-Role Conflicts",
      value: data.summary.active_role_conflicts,
      sub: "Auto-detected across 9 task markers",
    },
    {
      label: "Pending Escalations",
      value: data.summary.pending_escalations,
      sub: `Overdue SLA: ${data.summary.overdue_approvals}`,
    },
    {
      label: "Overrides (7 Days)",
      value: data.summary.single_owner_overrides_7d,
      sub: "Single-Owner Override logs",
    },
    {
      label: "Audit Anomalies (7 Days)",
      value: data.summary.anomaly_events_7d,
      sub: "Revoked PINs & offline discrepancies",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => (
        <ErpStatCard
          key={card.label}
          label={card.label}
          value={
            <p className="font-display text-xl font-semibold text-ink">{card.value}</p>
          }
          footer={card.sub}
        />
      ))}
    </div>
  );
}
