import type { ApprovalTimelineEntryDto } from "@japra/api-contract";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  FilePlus2,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

export interface ErpDocumentAuditEntry {
  label: string;
  actor: string;
  timestamp?: string | null;
  statusHint?: string | null;
  note?: string | null;
}

export type TimelineNodeTone = "mint" | "danger" | "warning" | "sky" | "lavender" | "neutral";

export interface UnifiedTimelineNode {
  key: string;
  tone: TimelineNodeTone;
  icon: LucideIcon;
  title: string;
  timestamp?: string | null;
  pillLabel?: string | null;
  pillTone?: "lavender" | "danger" | "warning" | "mint" | "neutral";
  actor?: string | null;
  isSystemActor?: boolean;
  note?: string | null;
}

export function resolveAuditActionTone(action: string): ErpStatusBadgeTone {
  const a = action.toUpperCase();
  if (a.includes("REJECT") || a.includes("CANCEL") || a.includes("VOID") || a.includes("REVERS")) {
    return "danger";
  }
  if (
    a.includes("APPROVE") ||
    a.includes("VERIFY") ||
    a.includes("CONFIRM") ||
    a.includes("RECEIV") ||
    a.includes("POSTED")
  ) {
    return "mint";
  }
  if (a.includes("ESCALAT") || a.includes("REQUEST_CHANGES") || a.includes("OVERDUE")) {
    return "warning";
  }
  if (a.includes("SUBMIT") || a.includes("RESUBMIT") || a.includes("SENT") || a.includes("EMAIL")) {
    return "sky";
  }
  if (a.includes("PENDING") || a.includes("AWAIT") || a.includes("AUTO")) return "lavender";
  return "neutral";
}

function resolveNodeVisual(
  actionOrLabel: string,
  extraHint?: string | null,
): { tone: TimelineNodeTone; icon: LucideIcon } {
  const text = `${actionOrLabel} ${extraHint ?? ""}`.toUpperCase();

  if (text.includes("SELF_CONFIRM") || text.includes("AUTO-CONFIRM") || text.includes("AUTO_CONFIRM")) {
    return { tone: "mint", icon: ShieldCheck };
  }
  if (text.includes("REJECT") || text.includes("CANCEL") || text.includes("VOID") || text.includes("REVERS")) {
    return { tone: "danger", icon: AlertTriangle };
  }
  if (text.includes("OVERDUE") || text.includes("ESCALAT") || text.includes("REQUEST_CHANGES")) {
    return { tone: "warning", icon: ArrowUpRight };
  }
  if (
    text.includes("APPROV") ||
    text.includes("VERIFY") ||
    text.includes("CONFIRM") ||
    text.includes("PAID") ||
    text.includes("RECEIV") ||
    text.includes("POSTED") ||
    text.includes("RESOLV")
  ) {
    return { tone: "mint", icon: Check };
  }
  if (text.includes("WHATSAPP")) {
    return { tone: "mint", icon: MessageCircle };
  }
  if (text.includes("EMAIL")) {
    return { tone: "sky", icon: Mail };
  }
  if (text.includes("SUBMIT") || text.includes("RESUBMIT") || text.includes("SENT")) {
    return { tone: "sky", icon: Send };
  }
  if (text.includes("PENDING") || text.includes("AWAIT") || text.includes("STATUS")) {
    return { tone: "lavender", icon: Clock };
  }
  if (text.includes("CREAT") || text.includes("DRAFT") || text.includes("START")) {
    return { tone: "neutral", icon: FilePlus2 };
  }
  return { tone: "neutral", icon: Sparkles };
}

function isSystemActorName(actor?: string | null): boolean {
  if (!actor) return false;
  const upper = actor.toUpperCase();
  return (
    upper.includes("AUTO-CONFIRM") ||
    upper.includes("AUTO_CONFIRM") ||
    upper.includes("SYSTEM") ||
    upper.includes("POLICY")
  );
}

function entryToNode(entry: ErpDocumentAuditEntry, idx: number): UnifiedTimelineNode {
  const isSystem = isSystemActorName(entry.actor);
  const visual = resolveNodeVisual(entry.label, `${entry.actor} ${entry.statusHint ?? ""}`);

  let title = entry.label;
  let actor: string | null = entry.actor;
  let pillLabel = entry.statusHint ?? null;
  let pillTone: UnifiedTimelineNode["pillTone"] = "neutral";

  if (entry.label.toUpperCase() === "STATUS") {
    title = entry.actor;
    actor = null;
  } else if (isSystem) {
    title = entry.actor.includes("Cash Policy")
      ? "Auto-Confirmed · Cash Policy"
      : entry.actor;
    actor = "System Policy";
    pillLabel = pillLabel ?? "System";
    pillTone = "lavender";
  }

  if (pillLabel) {
    const upperPill = pillLabel.toUpperCase();
    if (upperPill.includes("OVERDUE") || upperPill.includes("REJECT")) {
      pillTone = "danger";
    } else if (upperPill.includes("ESCALAT") || upperPill.includes("RESUBMIT")) {
      pillTone = "warning";
    } else if (upperPill.includes("APPROV") || upperPill.includes("PAID")) {
      pillTone = "mint";
    } else if (upperPill.includes("SYSTEM") || upperPill.includes("POLICY")) {
      pillTone = "lavender";
    }
  }

  return {
    key: `entry-${entry.label}-${entry.timestamp ?? idx}`,
    tone: visual.tone,
    icon: visual.icon,
    title,
    timestamp: entry.timestamp,
    pillLabel,
    pillTone,
    actor,
    isSystemActor: isSystem,
    note: entry.note,
  };
}

function timelineStepToNode(step: ApprovalTimelineEntryDto, idx: number): UnifiedTimelineNode {
  const upperAction = step.action.toUpperCase();
  const isAutoConfirm = upperAction.includes("SELF_CONFIRM") || upperAction.includes("AUTO_CONFIRM");
  const visual = resolveNodeVisual(step.action);

  const title = isAutoConfirm
    ? upperAction.includes("CASH")
      ? "Auto-Confirmed · Cash Policy"
      : "Auto-Confirmed"
    : formatEnumLabel(step.action);

  const roleLabel = step.role ? formatEnumLabel(step.role) : null;
  const pillLabel = isAutoConfirm ? "Cash Policy" : roleLabel;
  const pillTone: UnifiedTimelineNode["pillTone"] = isAutoConfirm
    ? "lavender"
    : visual.tone === "danger"
      ? "danger"
      : visual.tone === "warning"
        ? "warning"
        : "neutral";

  return {
    key: `step-${step.at}-${step.action}-${idx}`,
    tone: visual.tone,
    icon: visual.icon,
    title,
    timestamp: step.at,
    pillLabel,
    pillTone,
    actor: step.actor_name,
    isSystemActor: isAutoConfirm || isSystemActorName(step.actor_name),
    note: step.notes,
  };
}

function parseTimestampMs(timestamp?: string | null): number | null {
  if (!timestamp) return null;
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? null : ms;
}

function sortTimelineNodesChronologically(
  nodes: ReadonlyArray<UnifiedTimelineNode>,
): UnifiedTimelineNode[] {
  const result = [...nodes];
  const timestampedSlots: number[] = [];
  const timestampedItems: Array<{ node: UnifiedTimelineNode; ms: number; order: number }> = [];

  nodes.forEach((node, idx) => {
    const ms = parseTimestampMs(node.timestamp);
    if (ms !== null) {
      timestampedSlots.push(idx);
      timestampedItems.push({ node, ms, order: idx });
    }
  });

  timestampedItems.sort((a, b) => a.ms - b.ms || a.order - b.order);

  timestampedSlots.forEach((slotIdx, i) => {
    result[slotIdx] = timestampedItems[i].node;
  });

  return result;
}

export function buildUnifiedAuditNodes(
  entries: ReadonlyArray<ErpDocumentAuditEntry>,
  timeline?: ReadonlyArray<ApprovalTimelineEntryDto> | null,
): UnifiedTimelineNode[] {
  const hasTimeline = Boolean(timeline && timeline.length > 0);
  if (!hasTimeline || !timeline) {
    const eventNodes: UnifiedTimelineNode[] = [];
    const statusNodes: UnifiedTimelineNode[] = [];
    entries.forEach((entry, idx) => {
      const node = entryToNode(entry, idx);
      if (entry.label.toUpperCase() === "STATUS") {
        statusNodes.push(node);
      } else {
        eventNodes.push(node);
      }
    });
    return [...sortTimelineNodesChronologically(eventNodes), ...statusNodes];
  }

  const timelineActionsUpper = timeline.map((s) => s.action.toUpperCase());
  const timelineNotes = new Set(
    timeline.map((s) => s.notes?.trim()).filter((n): n is string => Boolean(n)),
  );

  const preNodes: UnifiedTimelineNode[] = [];
  const postNodes: UnifiedTimelineNode[] = [];
  const statusNodes: UnifiedTimelineNode[] = [];

  entries.forEach((entry, idx) => {
    const labelUpper = entry.label.toUpperCase();
    const hasUniqueNote = Boolean(entry.note?.trim() && !timelineNotes.has(entry.note.trim()));

    if (labelUpper.includes("CREAT")) {
      const hasCreatedInTimeline = timelineActionsUpper.some((a) => a.includes("CREAT"));
      if (!hasCreatedInTimeline) {
        preNodes.push(entryToNode(entry, idx));
      }
      return;
    }

    if (labelUpper === "ISSUED") {
      const hasIssuedInTimeline = timelineActionsUpper.some((a) => a.includes("ISSU"));
      if (!hasIssuedInTimeline) {
        preNodes.push(entryToNode(entry, idx));
      }
      return;
    }

    if (labelUpper === "STATUS") {
      statusNodes.push(entryToNode(entry, idx));
      return;
    }

    const coveredByTimeline =
      (labelUpper.includes("SUBMIT") &&
        timelineActionsUpper.some((a) => a.includes("SUBMIT") || a.includes("SELF_CONFIRM"))) ||
      ((labelUpper.includes("APPROV") || labelUpper.includes("DECISION")) &&
        timelineActionsUpper.some(
          (a) => a.includes("APPROV") || a.includes("REJECT") || a.includes("DECID"),
        )) ||
      (labelUpper.includes("CONFIRM") &&
        timelineActionsUpper.some((a) => a.includes("CONFIRM") || a.includes("APPROV")));

    if (!coveredByTimeline || hasUniqueNote) {
      postNodes.push(entryToNode(entry, idx));
    }
  });

  const stepNodes = timeline.map(timelineStepToNode);
  return [...sortTimelineNodesChronologically([...preNodes, ...stepNodes, ...postNodes]), ...statusNodes];
}
