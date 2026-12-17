import type {
  ProjectMilestoneStatus,
  ProjectStatus,
  ProjectTimesheetStatus,
} from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";

const PROJECT_TONE_OVERRIDES = {
  PROJECT_ACTIVE: "sky",
  TIMESHEET_SUBMITTED: "warning",
  MILESTONE_BILLED: "peach",
} as const;

const MILESTONE_TONE_OVERRIDES = {
  PENDING: "neutral",
  DELIVERABLE_UPLOADED: "lavender",
  BILLING_REQUESTED: "warning",
} as const;

const TIMESHEET_TONE_OVERRIDES = {
  DRAFT: "neutral",
  SUBMITTED: "warning",
  BILLED: "sky",
} as const;

export function resolveProjectStatusTone(status: ProjectStatus): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, PROJECT_TONE_OVERRIDES);
}

export function resolveMilestoneStatusTone(status: ProjectMilestoneStatus): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, MILESTONE_TONE_OVERRIDES);
}

export function resolveTimesheetStatusTone(status: ProjectTimesheetStatus): ErpStatusBadgeTone {
  return resolveErpStatusTone(status, TIMESHEET_TONE_OVERRIDES);
}

export const PROJECT_STATUS_TONE: Record<ProjectStatus, ErpStatusBadgeTone> = {
  PROJECT_ACTIVE: resolveProjectStatusTone("PROJECT_ACTIVE"),
  TIMESHEET_SUBMITTED: resolveProjectStatusTone("TIMESHEET_SUBMITTED"),
  MILESTONE_BILLED: resolveProjectStatusTone("MILESTONE_BILLED"),
  INVOICED: resolveProjectStatusTone("INVOICED"),
  CLOSED: resolveProjectStatusTone("CLOSED"),
};

export const MILESTONE_STATUS_TONE: Record<ProjectMilestoneStatus, ErpStatusBadgeTone> = {
  PENDING: resolveMilestoneStatusTone("PENDING"),
  IN_PROGRESS: resolveMilestoneStatusTone("IN_PROGRESS"),
  DELIVERABLE_UPLOADED: resolveMilestoneStatusTone("DELIVERABLE_UPLOADED"),
  BILLING_REQUESTED: resolveMilestoneStatusTone("BILLING_REQUESTED"),
  APPROVED: resolveMilestoneStatusTone("APPROVED"),
  INVOICED: resolveMilestoneStatusTone("INVOICED"),
};

export const TIMESHEET_STATUS_TONE: Record<ProjectTimesheetStatus, ErpStatusBadgeTone> = {
  DRAFT: resolveTimesheetStatusTone("DRAFT"),
  SUBMITTED: resolveTimesheetStatusTone("SUBMITTED"),
  APPROVED: resolveTimesheetStatusTone("APPROVED"),
  REJECTED: resolveTimesheetStatusTone("REJECTED"),
  BILLED: resolveTimesheetStatusTone("BILLED"),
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
