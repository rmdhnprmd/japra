"use client";

import type { DashboardProjectsSummaryDto } from "@japra/api-contract";
import Link from "next/link";
import { formatDateId } from "@/lib/workspace/formatters";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

interface ProjectsOverviewCardProps {
  summary: DashboardProjectsSummaryDto;
  isManagerView?: boolean;
}

export function ProjectsOverviewCard({
  summary,
  isManagerView = false,
}: ProjectsOverviewCardProps) {
  const pendingCount = isManagerView
    ? summary.submitted_timesheets_count + summary.pending_billing_count
    : summary.pending_timesheets_count;

  return (
    <ErpBentoCard
      title="Projects & Timesheets"
      icon="projects"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        <ErpTonePill tone={pendingCount > 0 ? "peach" : "mint"} className="px-2 tabular-nums">
          {pendingCount > 0 ? `${pendingCount} Pending` : `${summary.active_projects_count} Active`}
        </ErpTonePill>
      }
      justifyBetween
    >
      <div className="mt-3 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Active Projects</p>
            <p className="font-mono text-lg font-semibold tabular-nums text-ink">
              {summary.active_projects_count}
            </p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">
              {isManagerView ? "Awaiting Review" : "Open Timesheets"}
            </p>
            <p className="font-mono text-lg font-semibold tabular-nums text-ink">{pendingCount}</p>
          </div>
          <div className="rounded-xl bg-surface-2/60 p-2.5">
            <p className="text-[11px] text-muted">Weekly Billable</p>
            <p className="font-mono text-lg font-semibold tabular-nums text-ink">
              {summary.weekly_billable_hours.toFixed(1)}h
            </p>
          </div>
        </div>

        {summary.active_projects.length > 0 ? (
          <div className="divide-y divide-line/60 rounded-xl border border-line/70 bg-surface-2/30">
            {summary.active_projects.slice(0, 3).map((proj) => (
              <Link
                key={proj.id}
                href={`/projects?project_id=${proj.id}`}
                className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-surface-2/70"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">
                    <span className="font-mono text-[11px] text-accent">{proj.project_code}</span>{" "}
                    {proj.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {proj.customer_name ?? "Internal"} · Next milestone{" "}
                    {formatDateId(proj.next_milestone_due_date)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-ink">
                  {proj.avg_progress_pct}%
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">
            {summary.upcoming_milestones_count} upcoming milestones across your branch.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <Link href="/projects" className="font-medium text-accent hover:underline">
            Open Projects -&gt;
          </Link>
          <Link href="/projects/timesheets" className="font-medium text-accent hover:underline">
            Open Timesheets -&gt;
          </Link>
        </div>
      </div>
    </ErpBentoCard>
  );
}
