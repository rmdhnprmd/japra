import type { ApprovalItemDto } from "@japra/api-contract";
import { Clock } from "lucide-react";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface ApprovalAuditTimelineProps {
  timeline: ApprovalItemDto["timeline"];
}

export function ApprovalAuditTimeline({ timeline }: ApprovalAuditTimelineProps) {
  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
        <Clock className="size-3.5" aria-hidden />
        <span>Vertical Audit Timeline</span>
      </h3>
      <ol className="space-y-2 border-l-2 border-line pl-3.5">
        {timeline.map((step, idx) => (
          <li key={idx} className="rounded-lg border border-line bg-surface-2 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-ink">{formatEnumLabel(step.action)}</span>
              <span className="font-mono text-[10px] text-muted">{formatDateTimeId(step.at)}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              {step.actor_name} ({formatEnumLabel(step.role)})
            </p>
            {step.notes ? <p className="mt-1 text-[11.5px] text-ink">{step.notes}</p> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
