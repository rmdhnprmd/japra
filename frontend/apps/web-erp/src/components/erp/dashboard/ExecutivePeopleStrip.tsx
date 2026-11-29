import type { DashboardSummaryDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpSolidIcon } from "../shared/ErpSolidIcon";

type ExecutiveSummary = Extract<DashboardSummaryDto, { view_mode: "EXECUTIVE_TA" }>;

export function ExecutivePeopleStrip({ summary }: { summary: ExecutiveSummary }) {
  if (summary.kpis.active_employees_count === undefined) {
    return null;
  }

  const cards = [
    {
      label: "Active Staff",
      value: summary.kpis.active_employees_count,
      href: "/hr/staff",
      icon: "hr" as const,
      tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    },
    {
      label: "Payroll Batches",
      value: summary.kpis.pending_payroll_batches_count ?? 0,
      href: "/hr/payroll",
      icon: "billing" as const,
      tone: "bg-tint-sky text-[var(--tint-ink-sky)]",
    },
    {
      label: "Auditor Sign-Off",
      value: summary.kpis.awaiting_auditor_oversight_count ?? 0,
      href: "/hr/payroll",
      icon: "controls" as const,
      tone: "bg-tint-peach text-[var(--tint-ink-peach)]",
    },
  ];

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
          People &amp; Payroll
        </h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="flex items-center justify-between gap-3 rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition hover:border-line-strong"
          >
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-muted">
                {card.label}
              </p>
              <p className="mt-1 font-display text-3xl font-light tracking-[-0.03em] tabular-nums text-ink">
                {card.value}
              </p>
            </div>
            <span
              className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
            >
              <ErpSolidIcon name={card.icon} solid className="size-5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
