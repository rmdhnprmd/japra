"use client";

import type { ActivityLogEntryDto } from "@japra/api-contract";
import { ChevronDown, ChevronRight } from "lucide-react";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface ActivityLogEntryRowProps {
  entry: ActivityLogEntryDto;
  isExpanded: boolean;
  onToggle: () => void;
}

export function ActivityLogEntryRow({
  entry,
  isExpanded,
  onToggle,
}: ActivityLogEntryRowProps) {
  return (
    <div className="px-4 py-3 text-xs">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start justify-between gap-3 text-left"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {isExpanded ? (
            <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          ) : (
            <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-ink">{entry.event_type}</span>
              {entry.rule_code ? (
                <span className="rounded bg-tint-peach px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tint-ink-peach)]">
                  {entry.rule_code}
                </span>
              ) : null}
              {entry.branch_code ? (
                <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                  {entry.branch_code}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[11.5px] text-muted">
              Aktor: <span className="font-medium text-ink">{entry.actor_name}</span>
              {entry.target_type ? ` · Target: ${entry.target_type}` : ""}
              {entry.ip_address ? ` · IP: ${entry.ip_address}` : ""}
            </p>
          </div>
        </div>

        <span className="shrink-0 font-mono text-[11px] text-muted">
          {formatDateTimeId(entry.created_at)}
        </span>
      </button>

      {isExpanded ? (
        <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 font-mono text-[11px] text-ink">
          {JSON.stringify(
            {
              id: entry.id,
              target_id: entry.target_id,
              audit_metadata: entry.audit_metadata,
            },
            null,
            2,
          )}
        </pre>
      ) : null}
    </div>
  );
}
