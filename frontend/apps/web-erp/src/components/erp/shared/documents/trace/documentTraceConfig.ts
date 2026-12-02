import type {
  DocumentTraceReminderDto,
  DocumentTraceStepStatus,
} from "@japra/api-contract";
import {
  FileCheck,
  FileText,
  Package,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Truck,
  UserCheck,
  Wallet,
} from "lucide-react";

export const STEP_ICON_MAP = {
  "file-text": FileText,
  "file-check": FileCheck,
  package: Package,
  truck: Truck,
  receipt: Receipt,
  wallet: Wallet,
  "rotate-ccw": RotateCcw,
  "shield-check": ShieldCheck,
  "user-check": UserCheck,
} as const;

export function resolveStepIcon(iconKey: string) {
  if (iconKey in STEP_ICON_MAP) {
    return STEP_ICON_MAP[iconKey as keyof typeof STEP_ICON_MAP];
  }
  return FileText;
}

export interface TraceStatusStyle {
  nodeBg: string;
  nodeBorder: string;
  nodeText: string;
  ringColor: string;
  badgeBg: string;
  badgeText: string;
  connectorStroke: string;
  isDashed: boolean;
}

export const STATUS_STYLE: Record<DocumentTraceStepStatus, TraceStatusStyle> = {
  completed: {
    nodeBg: "bg-emerald-500/15",
    nodeBorder: "border-emerald-500/60",
    nodeText: "text-emerald-600 dark:text-emerald-400",
    ringColor: "border-emerald-500/40",
    badgeBg: "bg-emerald-500/12",
    badgeText: "text-emerald-700 dark:text-emerald-300",
    connectorStroke: "stroke-emerald-500",
    isDashed: false,
  },
  active: {
    nodeBg: "bg-accent/15",
    nodeBorder: "border-accent",
    nodeText: "text-accent",
    ringColor: "border-accent/55",
    badgeBg: "bg-accent/12",
    badgeText: "text-accent",
    connectorStroke: "stroke-accent",
    isDashed: false,
  },
  partial: {
    nodeBg: "bg-amber-500/15",
    nodeBorder: "border-amber-500/70",
    nodeText: "text-amber-600 dark:text-amber-400",
    ringColor: "border-amber-500/50",
    badgeBg: "bg-amber-500/12",
    badgeText: "text-amber-700 dark:text-amber-300",
    connectorStroke: "stroke-amber-500",
    isDashed: false,
  },
  warning: {
    nodeBg: "bg-amber-500/15",
    nodeBorder: "border-amber-500/70",
    nodeText: "text-amber-600 dark:text-amber-400",
    ringColor: "border-amber-500/40",
    badgeBg: "bg-amber-500/12",
    badgeText: "text-amber-700 dark:text-amber-300",
    connectorStroke: "stroke-amber-500/70",
    isDashed: true,
  },
  cancelled: {
    nodeBg: "bg-rose-500/15",
    nodeBorder: "border-rose-500/60",
    nodeText: "text-rose-600 dark:text-rose-400",
    ringColor: "border-rose-500/40",
    badgeBg: "bg-rose-500/12",
    badgeText: "text-rose-700 dark:text-rose-300",
    connectorStroke: "stroke-rose-500/60",
    isDashed: true,
  },
  pending: {
    nodeBg: "bg-bg/80",
    nodeBorder: "border-line-strong",
    nodeText: "text-muted",
    ringColor: "border-line-strong/40",
    badgeBg: "bg-bg/80",
    badgeText: "text-muted",
    connectorStroke: "stroke-line-strong",
    isDashed: true,
  },
};

export function isConnectorLit(
  prevStatus: DocumentTraceStepStatus,
  nextStatus: DocumentTraceStepStatus,
): boolean {
  if (prevStatus === "completed" && nextStatus !== "pending") return true;
  if (prevStatus === "partial" && nextStatus !== "pending") return true;
  return false;
}

export function isConnectorFlowing(
  prevStatus: DocumentTraceStepStatus,
  nextStatus: DocumentTraceStepStatus,
): boolean {
  if (
    prevStatus === "completed" &&
    (nextStatus === "active" || nextStatus === "partial" || nextStatus === "pending")
  ) {
    return true;
  }
  if (prevStatus === "active" && nextStatus === "pending") {
    return true;
  }
  if (prevStatus === "partial") return true;
  return false;
}

export function getReminderCacheKey(reminder: DocumentTraceReminderDto): string {
  return `${reminder.document_type}:${reminder.document_id}:${reminder.stage_key}`;
}
