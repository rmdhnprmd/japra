import type { DashboardOperationalTaskCounterDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpSolidIcon, type ErpIconKey } from "../../shared/ui/ErpSolidIcon";
import { ErpCardActionPill, ErpTonePill } from "./ErpPills";

const MODULE_STYLE: Readonly<Record<string, { icon: ErpIconKey; tone: string }>> = {
  PURCHASING: { icon: "purchasing", tone: "bg-tint-peach text-[var(--tint-ink-peach)]" },
  INVENTORY: { icon: "inventory", tone: "bg-tint-sky text-[var(--tint-ink-sky)]" },
  SALES: { icon: "sales", tone: "bg-tint-mint text-[var(--tint-ink-mint)]" },
  FINANCE: { icon: "finance", tone: "bg-tint-sky text-[var(--tint-ink-sky)]" },
  HR_PAYROLL: { icon: "hr", tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]" },
  POS: { icon: "pos", tone: "bg-tint-mint text-[var(--tint-ink-mint)]" },
  APPROVALS: { icon: "approvals", tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]" },
  PROJECTS: { icon: "projects", tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]" },
};

const FALLBACK_STYLE: { icon: ErpIconKey; tone: string } = {
  icon: "dashboard",
  tone: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
};

interface OperationalTaskCounterCardProps {
  task: DashboardOperationalTaskCounterDto;
}

export function OperationalTaskCounterCard({ task }: OperationalTaskCounterCardProps) {
  const meta = MODULE_STYLE[task.module.toUpperCase()] ?? FALLBACK_STYLE;

  return (
    <Link
      href={task.href}
      className="group flex h-full flex-col justify-between rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-card)] transition hover:border-line-strong"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex size-9 items-center justify-center rounded-xl ${meta.tone}`}>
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
}
