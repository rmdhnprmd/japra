import type { ControlsOverviewDto } from "@japra/api-contract";

interface ControlsSummaryStripProps {
  data: ControlsOverviewDto;
}

export function ControlsSummaryStrip({ data }: ControlsSummaryStripProps) {
  const cards = [
    {
      label: "SoD Profile",
      value: data.tenant.sod_profile,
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
      sub: "SINGLE_OWNER_OVERRIDE logs",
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
        <div key={card.label} className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{card.label}</p>
          <p className="mt-1.5 font-display text-xl font-semibold text-ink">{card.value}</p>
          <p className="mt-1 text-[11px] text-muted">{card.sub}</p>
        </div>
      ))}
    </div>
  );
}
