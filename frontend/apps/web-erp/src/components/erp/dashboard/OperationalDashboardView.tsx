import type { DashboardSummaryDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpSolidIcon, type ErpIconKey } from "../shared/ui/ErpSolidIcon";
import { ErpCardActionPill, ErpTonePill } from "./widgets/ErpPills";

type OperationalSummary = Exclude<
  DashboardSummaryDto,
  { view_mode: "EXECUTIVE_TA" } | { view_mode: "BRANCH_MANAGER" }
>;

const MODULE_STYLE: Readonly<Record<string, { icon: ErpIconKey; tone: string }>> = {
  PURCHASING: { icon: "purchasing", tone: "bg-tint-peach text-[var(--tint-ink-peach)]" },
  INVENTORY: { icon: "inventory", tone: "bg-tint-sky text-[var(--tint-ink-sky)]" },
  SALES: { icon: "sales", tone: "bg-tint-mint text-[var(--tint-ink-mint)]" },
  FINANCE: { icon: "finance", tone: "bg-tint-sky text-[var(--tint-ink-sky)]" },
  HR_PAYROLL: { icon: "hr", tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]" },
  APPROVALS: { icon: "approvals", tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]" },
};

export function OperationalDashboardView({ summary }: { summary: OperationalSummary }) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {summary.tasks.map((task) => {
        const meta = MODULE_STYLE[task.module.toUpperCase()] ?? {
          icon: "dashboard" as const,
          tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
        };
        return (
          <Link
            key={task.title}
            href={task.href}
            className="group flex flex-col justify-between rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-card)] transition hover:border-line-strong"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex size-9 items-center justify-center rounded-xl ${meta.tone}`}
              >
                <ErpSolidIcon name={meta.icon} solid className="size-4.5" />
              </span>
              <ErpTonePill className="text-[10px] uppercase tracking-[0.06em]">
                {task.module.replace("_", " ")}
              </ErpTonePill>
            </div>

            <div className="mt-4">
              <p className="font-display text-4xl font-light tracking-[-0.03em] tabular-nums text-ink">
                {task.count}
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-ink">{task.title}</p>
                <ErpCardActionPill />
              </div>
            </div>
          </Link>
        );
      })}
    </section>
  );
}
