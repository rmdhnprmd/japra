import type { DocumentSlaDto, DocumentSlaState } from "@japra/api-contract";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";

const AT_RISK_SECONDS = 4 * 3600;
const AT_RISK_ELAPSED_PERCENT = 75;

export interface LiveSlaSnapshot {
  state: DocumentSlaState;
  remainingSeconds: number | null;
  elapsedPercent: number;
  isActive: boolean;
  isOverdue: boolean;
  headline: string;
  /** Primary focal value (e.g. "23h 57m") for refined typographic emphasis. */
  metricValue: string | null;
  /** Supporting context paired with metricValue (e.g. "remaining before SLA breach"). */
  metricContext: string;
  compactLabel: string;
  dueLabel: string | null;
  decidedLabel: string | null;
}

export interface SlaStateStyle {
  badgeTone: ErpStatusBadgeTone;
  badgeLabel: string;
  barClass: string;
  dotClass: string;
  statusTextClass: string;
  surfaceClass: string;
  metricClass: string;
}

export const SLA_STATE_STYLE: Record<DocumentSlaState, SlaStateStyle> = {
  on_track: {
    badgeTone: "mint",
    badgeLabel: "On Track",
    barClass: "bg-emerald-500/90 dark:bg-emerald-400",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    statusTextClass: "text-emerald-700 dark:text-emerald-300",
    surfaceClass: "border-line bg-surface",
    metricClass: "text-ink",
  },
  at_risk: {
    badgeTone: "warning",
    badgeLabel: "At Risk",
    barClass: "bg-amber-500 dark:bg-amber-400",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    statusTextClass: "text-amber-700 dark:text-amber-300",
    surfaceClass: "border-amber-500/35 bg-amber-500/[0.03] dark:bg-amber-400/[0.05]",
    metricClass: "text-amber-800 dark:text-amber-200",
  },
  breached: {
    badgeTone: "danger",
    badgeLabel: "SLA Breached",
    barClass: "bg-danger",
    dotClass: "bg-danger",
    statusTextClass: "text-danger",
    surfaceClass: "border-danger/35 bg-danger/[0.03] dark:bg-danger/[0.06]",
    metricClass: "text-danger",
  },
  paused: {
    badgeTone: "warning",
    badgeLabel: "SLA Paused",
    barClass: "bg-muted/45",
    dotClass: "bg-muted",
    statusTextClass: "text-muted",
    surfaceClass: "border-line bg-surface",
    metricClass: "text-ink",
  },
  completed_on_time: {
    badgeTone: "mint",
    badgeLabel: "Within SLA",
    barClass: "bg-emerald-500/90 dark:bg-emerald-400",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    statusTextClass: "text-emerald-700 dark:text-emerald-300",
    surfaceClass: "border-line bg-surface",
    metricClass: "text-ink",
  },
  completed_overdue: {
    badgeTone: "danger",
    badgeLabel: "Past SLA",
    barClass: "bg-danger",
    dotClass: "bg-danger",
    statusTextClass: "text-danger",
    surfaceClass: "border-line bg-surface",
    metricClass: "text-ink",
  },
  cancelled: {
    badgeTone: "surface",
    badgeLabel: "Cancelled",
    barClass: "bg-muted/35",
    dotClass: "bg-muted/70",
    statusTextClass: "text-muted",
    surfaceClass: "border-line bg-surface",
    metricClass: "text-muted",
  },
};

export function formatSlaDuration(rawSeconds: number): string {
  const abs = Math.abs(Math.round(rawSeconds));
  if (abs < 60) return "< 1m";
  const totalMinutes = Math.floor(abs / 60);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

export function formatSlaTimestamp(
  iso: string | null | undefined,
  timezone?: string | null,
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  try {
    return new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: timezone || undefined,
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toLocaleString("en-US");
  }
}

export function computeLiveSlaSnapshot(sla: DocumentSlaDto, nowMs: number): LiveSlaSnapshot {
  const dueLabel = formatSlaTimestamp(sla.sla_due_at, sla.timezone);
  const decidedLabel = formatSlaTimestamp(sla.decided_at, sla.timezone);

  if (!sla.is_active) {
    const decisionVerb =
      sla.status === "REJECTED"
        ? "Rejected"
        : sla.status === "CANCELLED"
          ? "Cancelled"
          : "Approved";

    if (sla.sla_state === "cancelled") {
      return {
        state: "cancelled",
        remainingSeconds: null,
        elapsedPercent: sla.elapsed_percent,
        isActive: false,
        isOverdue: false,
        headline: "Approval workflow cancelled",
        metricValue: null,
        metricContext: "Approval workflow cancelled",
        compactLabel: "Cancelled",
        dueLabel,
        decidedLabel,
      };
    }

    if (sla.sla_state === "completed_overdue" && sla.decided_at && sla.sla_due_at) {
      const lateSeconds = Math.max(
        0,
        Math.round((Date.parse(sla.decided_at) - Date.parse(sla.sla_due_at)) / 1000),
      );
      const lateText = formatSlaDuration(lateSeconds);
      return {
        state: "completed_overdue",
        remainingSeconds: null,
        elapsedPercent: 100,
        isActive: false,
        isOverdue: true,
        headline: `${decisionVerb} ${lateText} past SLA`,
        metricValue: lateText,
        metricContext: `${decisionVerb} past SLA`,
        compactLabel: `Past SLA (+${lateText})`,
        dueLabel,
        decidedLabel,
      };
    }

    return {
      state: "completed_on_time",
      remainingSeconds: null,
      elapsedPercent: sla.elapsed_percent,
      isActive: false,
      isOverdue: false,
      headline: `${decisionVerb} within SLA`,
      metricValue: null,
      metricContext: `${decisionVerb} within SLA`,
      compactLabel: "Within SLA",
      dueLabel,
      decidedLabel,
    };
  }

  if (sla.sla_state === "paused" || Boolean(sla.sla_paused_at)) {
    const hasRemaining = sla.remaining_seconds !== null && sla.remaining_seconds > 0;
    const remainingText = hasRemaining ? formatSlaDuration(sla.remaining_seconds!) : null;
    const pausedDuration = remainingText
      ? `${remainingText} left when paused`
      : "Timer paused awaiting revision";
    return {
      state: "paused",
      remainingSeconds: sla.remaining_seconds,
      elapsedPercent: sla.elapsed_percent,
      isActive: true,
      isOverdue: false,
      headline: `SLA paused · ${pausedDuration}`,
      metricValue: remainingText,
      metricContext: remainingText ? "remaining (paused)" : "Timer paused awaiting revision",
      compactLabel: "SLA Paused",
      dueLabel,
      decidedLabel,
    };
  }

  const dueMs = sla.sla_due_at ? Date.parse(sla.sla_due_at) : Number.NaN;
  const startedMs = sla.started_at ? Date.parse(sla.started_at) : Number.NaN;

  const remainingSeconds =
    Number.isFinite(dueMs) && Number.isFinite(nowMs)
      ? Math.round((dueMs - nowMs) / 1000)
      : sla.remaining_seconds;

  let elapsedPercent = sla.elapsed_percent;
  if (
    Number.isFinite(nowMs) &&
    Number.isFinite(startedMs) &&
    Number.isFinite(dueMs) &&
    dueMs > startedMs
  ) {
    const ratio = (nowMs - startedMs) / (dueMs - startedMs);
    elapsedPercent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }

  const isOverdue = remainingSeconds !== null ? remainingSeconds < 0 : sla.is_overdue;
  let state: DocumentSlaState = "on_track";
  if (isOverdue) {
    state = "breached";
  } else if (
    (remainingSeconds !== null && remainingSeconds <= AT_RISK_SECONDS) ||
    elapsedPercent >= AT_RISK_ELAPSED_PERCENT
  ) {
    state = "at_risk";
  }

  if (remainingSeconds === null) {
    return {
      state,
      remainingSeconds: null,
      elapsedPercent,
      isActive: true,
      isOverdue,
      headline: isOverdue ? "SLA target exceeded" : "SLA timer active",
      metricValue: null,
      metricContext: isOverdue ? "SLA target exceeded" : "SLA timer active",
      compactLabel: isOverdue ? "Overdue" : "On Track",
      dueLabel,
      decidedLabel,
    };
  }

  const durationText = formatSlaDuration(remainingSeconds);
  return {
    state,
    remainingSeconds,
    elapsedPercent: isOverdue ? 100 : elapsedPercent,
    isActive: true,
    isOverdue,
    headline: isOverdue
      ? `SLA breached by ${durationText}`
      : `${durationText} remaining before SLA breach`,
    metricValue: durationText,
    metricContext: isOverdue ? "past SLA deadline" : "remaining before SLA breach",
    compactLabel: isOverdue ? `Overdue ${durationText}` : `${durationText} left`,
    dueLabel,
    decidedLabel,
  };
}
