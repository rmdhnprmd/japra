import type { ProjectTimesheetDto } from "@japra/api-contract";
import type { TimesheetEntryInput } from "@/lib/workspace/client/projectTimesheetsClient";
import { addDaysIso, currentMondayIso } from "../projectStatusMeta";

export type TimesheetTab = "entry" | "review" | "summary";

export interface DraftTimesheetFormState {
  editingId: string | null;
  projectId: string;
  periodStart: string;
  periodEnd: string;
  notes: string;
  entries: TimesheetEntryInput[];
}

export type PendingLeaveIntent =
  | { type: "tab"; tab: TimesheetTab }
  | { type: "route"; href: string }
  | { type: "edit"; ts: ProjectTimesheetDto }
  | { type: "reset" };

export function buildBlankTimesheetDraft(projectId: string): DraftTimesheetFormState {
  const start = currentMondayIso();
  return {
    editingId: null,
    projectId,
    periodStart: start,
    periodEnd: addDaysIso(start, 6),
    notes: "",
    entries: [
      {
        milestone_id: null,
        work_date: start,
        task_title: "",
        activity_notes: "",
        hours: 8,
        is_billable: true,
      },
    ],
  };
}

export function mapTimesheetToDraft(ts: ProjectTimesheetDto): DraftTimesheetFormState {
  return {
    editingId: ts.id,
    projectId: ts.project_id,
    periodStart: ts.period_start,
    periodEnd: ts.period_end,
    notes: ts.notes ?? "",
    entries: ts.entries.map((e) => ({
      milestone_id: e.milestone_id,
      work_date: e.work_date,
      task_title: e.task_title,
      activity_notes: e.activity_notes,
      hours: e.hours,
      is_billable: e.is_billable,
    })),
  };
}
