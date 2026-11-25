import type { DashboardSummaryDto } from "@japra/api-contract";
import Link from "next/link";

type OperationalSummary = Exclude<
  DashboardSummaryDto,
  { view_mode: "EXECUTIVE_TA" } | { view_mode: "BRANCH_MANAGER" }
>;

interface OperationalDashboardViewProps {
  summary: OperationalSummary;
}

export function OperationalDashboardView({ summary }: OperationalDashboardViewProps) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {summary.tasks.map((task) => (
        <Link
          key={task.title}
          href={task.href}
          className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60"
        >
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{task.module}</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-ink">{task.count}</p>
          <p className="mt-1 text-xs text-muted">{task.title}</p>
        </Link>
      ))}
    </section>
  );
}
