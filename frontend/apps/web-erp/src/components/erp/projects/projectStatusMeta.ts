import type {
  ProjectMilestoneStatus,
  ProjectStatus,
  ProjectTimesheetStatus,
} from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

export const PROJECT_STATUS_TONE: Record<ProjectStatus, ErpStatusBadgeTone> = {
  PROJECT_ACTIVE: "sky",
  TIMESHEET_SUBMITTED: "warning",
  MILESTONE_BILLED: "peach",
  INVOICED: "mint",
  CLOSED: "neutral",
};

export const MILESTONE_STATUS_TONE: Record<ProjectMilestoneStatus, ErpStatusBadgeTone> = {
  PENDING: "neutral",
  IN_PROGRESS: "sky",
  DELIVERABLE_UPLOADED: "lavender",
  BILLING_REQUESTED: "warning",
  APPROVED: "mint",
  INVOICED: "mint",
};

export const TIMESHEET_STATUS_TONE: Record<ProjectTimesheetStatus, ErpStatusBadgeTone> = {
  DRAFT: "neutral",
  SUBMITTED: "warning",
  APPROVED: "mint",
  REJECTED: "danger",
  BILLED: "sky",
};

export function currentMondayIso(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}

export function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
