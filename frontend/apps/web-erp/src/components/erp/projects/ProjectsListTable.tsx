"use client";

import type { ProjectSummaryDto } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { PROJECT_STATUS_TONE } from "./projectStatusMeta";

interface ProjectsListTableProps {
  projects: ProjectSummaryDto[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string) => void;
}

export function ProjectsListTable({
  projects,
  selectedProjectId,
  onSelectProject,
}: ProjectsListTableProps) {
  return (
    <ErpTableShell
      head={
        <tr>
          <th className="px-4 py-3 text-left">Project</th>
          <th className="px-4 py-3 text-left">Client / Contract</th>
          <th className="px-4 py-3 text-right">Budget Burn</th>
          <th className="px-4 py-3 text-right">Contract Value</th>
          <th className="px-4 py-3 text-left">Progress</th>
          <th className="px-4 py-3 text-left">Status</th>
          <th className="px-4 py-3 text-right">Action</th>
        </tr>
      }
    >
      {projects.length === 0 ? (
        <ErpTableEmptyRow colSpan={7} message="No projects match the current filters." />
      ) : (
        projects.map((p) => {
          const isSelected = selectedProjectId === p.id;
          return (
            <tr
              key={p.id}
              className={isSelected ? "bg-surface-2/80" : "hover:bg-surface-2/60"}
            >
              <td className="px-4 py-3">
                <p className="font-mono text-xs font-semibold text-ink">{p.project_code}</p>
                <p className="text-sm font-medium text-ink">{p.name}</p>
                <p className="text-[11px] text-muted">
                  {p.branch_name ?? "Branch"} · {p.members_count} members · Due {formatDateId(p.due_date)}
                </p>
              </td>
              <td className="px-4 py-3 text-xs text-ink">
                <p className="font-medium">{p.customer_name ?? "Internal / Unassigned"}</p>
                <p className="font-mono text-[11px] text-muted">
                  {p.contract_reference || p.so_number || "No contract ref"}
                </p>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                <span className="font-semibold">{p.logged_hours.toFixed(1)}h</span> / {p.budget_hours.toFixed(1)}h
                <div className="text-[11px] text-muted">{p.approved_hours.toFixed(1)}h approved</div>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                {formatIdr(p.contract_value)}
              </td>
              <td className="px-4 py-3">
                <div className="w-28 space-y-1">
                  <div className="flex justify-between font-mono text-[11px] text-muted">
                    <span>{p.milestones_count} ms</span>
                    <span>{p.avg_milestone_progress_pct}%</span>
                  </div>
                  <ErpProgressBar value={p.avg_milestone_progress_pct} />
                </div>
              </td>
              <td className="px-4 py-3">
                <ErpStatusBadge tone={PROJECT_STATUS_TONE[p.status]}>
                  {formatEnumLabel(p.status)}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-3 text-right">
                <ErpButton
                  variant={isSelected ? "primary" : "secondary"}
                  size="xs"
                  onClick={() => onSelectProject(p.id)}
                >
                  {isSelected ? "Inspecting" : "Open"}
                </ErpButton>
              </td>
            </tr>
          );
        })
      )}
    </ErpTableShell>
  );
}
