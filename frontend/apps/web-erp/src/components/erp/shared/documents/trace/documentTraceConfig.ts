import type {
  DocumentTraceDto,
  DocumentTraceReminderDto,
  DocumentTraceStepDto,
  DocumentTraceStepStatus,
} from "@japra/api-contract";
import {
  FileCheck,
  FileText,
  Landmark,
  Package,
  Receipt,
  RotateCcw,
  Scale,
  ShieldCheck,
  Truck,
  UserCheck,
  Wallet,
} from "lucide-react";

export const STEP_ICON_MAP = {
  "file-text": FileText,
  "file-check": FileCheck,
  landmark: Landmark,
  package: Package,
  truck: Truck,
  receipt: Receipt,
  scale: Scale,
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
  nodeClass: string;
  haloClass: string;
  ringColor: string;
  indexText: string;
  titleText: string;
  statusText: string;
  pillBorder: string;
  pillDot: string;
  pillText: string;
  connectorBg: string;
  isDashed: boolean;
}

export const STATUS_STYLE: Record<DocumentTraceStepStatus, TraceStatusStyle> = {
  completed: {
    nodeClass:
      "border-transparent bg-gradient-to-br from-accent to-accent/80 text-[var(--accent-ink)] shadow-[0_8px_22px_-6px_color-mix(in_srgb,var(--accent)_45%,transparent)]",
    haloClass: "",
    ringColor: "border-accent/40",
    indexText: "text-accent",
    titleText: "text-ink",
    statusText: "text-muted",
    pillBorder: "border-accent/35 bg-accent/[0.06]",
    pillDot: "bg-accent",
    pillText: "text-accent",
    connectorBg: "bg-[var(--accent-hover)]",
    isDashed: false,
  },
  active: {
    nodeClass:
      "border-[1.5px] border-accent bg-surface text-accent shadow-[0_0_24px_-4px_color-mix(in_srgb,var(--accent)_45%,transparent)]",
    haloClass: "ring-[6px] ring-accent/15",
    ringColor: "border-accent/55",
    indexText: "text-accent",
    titleText: "text-ink",
    statusText: "text-muted",
    pillBorder: "border-accent/35 bg-accent/[0.06]",
    pillDot: "bg-accent",
    pillText: "text-accent",
    connectorBg: "bg-[var(--accent-hover)]",
    isDashed: false,
  },
  partial: {
    nodeClass:
      "border-[1.5px] border-amber-500 bg-surface text-amber-600 dark:text-amber-400 shadow-[0_0_20px_-4px_rgba(245,158,11,0.35)]",
    haloClass: "ring-[6px] ring-amber-500/15",
    ringColor: "border-amber-500/50",
    indexText: "text-amber-600 dark:text-amber-400",
    titleText: "text-ink",
    statusText: "text-muted",
    pillBorder: "border-amber-500/35 bg-amber-500/[0.08]",
    pillDot: "bg-amber-500",
    pillText: "text-amber-700 dark:text-amber-300",
    connectorBg: "bg-amber-500",
    isDashed: false,
  },
  warning: {
    nodeClass:
      "border border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    haloClass: "",
    ringColor: "border-amber-500/40",
    indexText: "text-amber-600 dark:text-amber-400",
    titleText: "text-ink",
    statusText: "text-amber-700/90 dark:text-amber-300/90",
    pillBorder: "border-amber-500/35 bg-amber-500/[0.08]",
    pillDot: "bg-amber-500",
    pillText: "text-amber-700 dark:text-amber-300",
    connectorBg: "bg-amber-500/70",
    isDashed: true,
  },
  cancelled: {
    nodeClass:
      "border border-rose-500/60 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    haloClass: "",
    ringColor: "border-rose-500/40",
    indexText: "text-rose-600 dark:text-rose-400",
    titleText: "text-ink/80",
    statusText: "text-rose-600/90 dark:text-rose-400/90",
    pillBorder: "border-rose-500/35 bg-rose-500/[0.08]",
    pillDot: "bg-rose-500",
    pillText: "text-rose-600 dark:text-rose-400",
    connectorBg: "bg-rose-500/60",
    isDashed: true,
  },
  pending: {
    nodeClass: "border border-line-strong bg-surface text-muted/70",
    haloClass: "",
    ringColor: "border-line-strong/40",
    indexText: "text-muted/65",
    titleText: "text-ink/65",
    statusText: "text-muted/75",
    pillBorder: "border-line-strong bg-surface-2/80",
    pillDot: "bg-muted",
    pillText: "text-muted",
    connectorBg: "bg-line-strong",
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

export function isConnectorMomentum(
  prevStatus: DocumentTraceStepStatus,
  nextStatus: DocumentTraceStepStatus,
): boolean {
  if (prevStatus === "active" && nextStatus === "pending") return true;
  if (prevStatus === "partial" && nextStatus === "pending") return true;
  if (prevStatus === "completed" && nextStatus === "pending") return true;
  return false;
}

export function getReminderCacheKey(reminder: DocumentTraceReminderDto): string {
  return `${reminder.document_type}:${reminder.document_id}:${reminder.stage_key}`;
}

export function formatStepIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

export interface TraceHeaderContext {
  eyebrow: string;
  headline: string;
  statusLabel: string | null;
  statusKey: DocumentTraceStepStatus;
  summarySegments: string[];
  stageNumber: number;
  totalStages: number;
}

export function resolveTraceHeaderContext(
  trace: DocumentTraceDto,
  title: string,
): TraceHeaderContext {
  const currentFlagIndex = trace.steps.findIndex((s) => s.is_current_stage);
  const currentKeyIndex =
    currentFlagIndex >= 0
      ? currentFlagIndex
      : trace.current_stage_key
        ? trace.steps.findIndex((s) => s.key === trace.current_stage_key)
        : -1;
  const currentStep =
    currentKeyIndex >= 0 ? trace.steps[currentKeyIndex] : trace.steps[0];

  let currentDocNumber: string | null = null;
  for (const step of trace.steps) {
    const doc = step.documents.find((d) => d.is_current);
    if (doc) {
      currentDocNumber = doc.number;
      break;
    }
  }

  const activeStepIndex = trace.steps.findIndex(
    (s) => s.status === "active" || s.status === "partial",
  );
  const completedCount = trace.steps.filter((s) => s.status === "completed").length;
  const stageNumber =
    currentKeyIndex >= 0
      ? currentKeyIndex + 1
      : activeStepIndex >= 0
        ? activeStepIndex + 1
        : Math.max(1, Math.min(trace.steps.length, completedCount));

  const escapedDocNumber = currentDocNumber
    ? currentDocNumber.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    : null;
  const escapedStatusLabel = currentStep?.status_label
    ? currentStep.status_label.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    : null;
  const redundantDocPattern = escapedDocNumber
    ? new RegExp(
        `^${escapedDocNumber}(?:\\s*\\([^)]*\\)${escapedStatusLabel ? `|\\s+${escapedStatusLabel}` : ""})?$`,
        "i",
      )
    : null;

  const summarySegments = trace.summary_text
    ? trace.summary_text
        .split(/\s*[·|]\s*/)
        .map((segment) => segment.trim())
        .filter((segment) => {
          if (!segment) return false;
          if (redundantDocPattern && redundantDocPattern.test(segment)) {
            return false;
          }
          return true;
        })
    : [];

  return {
    eyebrow: title.toUpperCase(),
    headline: currentDocNumber ?? title,
    statusLabel: currentStep?.status_label ?? null,
    statusKey: currentStep?.status ?? "pending",
    summarySegments,
    stageNumber,
    totalStages: trace.steps.length,
  };
}

export type ParsedTraceMetric =
  | { kind: "currency"; currency: string; amount: string; prefix?: string }
  | { kind: "text"; value: string };

const CURRENCY_METRIC_REGEX = /^(.*?)\b(Rp|IDR|USD|\$)\s*([\d.,]+(?:\s*[A-Za-z]+)?)$/i;

export function parseTraceMetric(metricText: string | null | undefined): ParsedTraceMetric | null {
  if (!metricText) return null;
  const trimmed = metricText.trim();
  if (!trimmed) return null;

  const match = CURRENCY_METRIC_REGEX.exec(trimmed);
  if (match) {
    const prefix = match[1]?.trim().replace(/[:\-–—·|•]\s*$/, "").trim();
    const currency = match[2];
    const amount = match[3];
    return {
      kind: "currency",
      currency: currency.toLowerCase() === "rp" ? "Rp" : currency.toUpperCase(),
      amount,
      prefix: prefix || undefined,
    };
  }

  return { kind: "text", value: trimmed };
}

export function resolveSecondaryDocumentAction(
  step: DocumentTraceStepDto,
): { label: string; href: string } | null {
  const targetDoc = step.documents.find(
    (doc) => !doc.is_current && doc.href && doc.href !== step.next_action?.href,
  );
  if (!targetDoc?.href) return null;
  return {
    label: `Open ${step.label}`,
    href: targetDoc.href,
  };
}
