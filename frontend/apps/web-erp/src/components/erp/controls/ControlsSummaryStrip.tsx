import type { ControlsOverviewDto } from "@japra/api-contract";

interface ControlsSummaryStripProps {
  data: ControlsOverviewDto;
}

export function ControlsSummaryStrip({ data }: ControlsSummaryStripProps) {
  const cards = [
    {
      label: "Profil SoD",
      value: data.tenant.sod_profile,
      sub: `Entitas ${data.tenant.entity_type}`,
    },
    {
      label: "Konflik Multi-Peran",
      value: data.summary.active_role_conflicts,
      sub: "Deteksi otomatis 9 Task Markers",
    },
    {
      label: "Eskalasi Pending",
      value: data.summary.pending_escalations,
      sub: `Overdue SLA: ${data.summary.overdue_approvals}`,
    },
    {
      label: "Override (7 Hari)",
      value: data.summary.single_owner_overrides_7d,
      sub: "Log SINGLE_OWNER_OVERRIDE",
    },
    {
      label: "Anomali Audit (7 Hari)",
      value: data.summary.anomaly_events_7d,
      sub: "PIN dicabut & selisih offline",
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
