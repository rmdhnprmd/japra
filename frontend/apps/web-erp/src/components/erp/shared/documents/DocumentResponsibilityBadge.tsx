"use client";

import type { DocumentTraceResponsibilityDto } from "@japra/api-contract";
import { AlertTriangle, UserCheck, Users } from "lucide-react";

interface DocumentResponsibilityBadgeProps {
  responsibility: DocumentTraceResponsibilityDto;
  className?: string;
}

/**
 * Reusable presentational badge showing who is responsible for the next action
 * on a Document Trace stage (viewer-eligible highlight, waiting-for PICs, or branch gap warning).
 */
export function DocumentResponsibilityBadge({
  responsibility,
  className = "",
}: DocumentResponsibilityBadgeProps) {
  const {
    action_label,
    role_labels,
    eligible_users,
    total_eligible_count,
    is_viewer_eligible,
  } = responsibility;

  const roleSummary = role_labels.length > 0 ? role_labels.join(" / ") : "Assigned Staff";

  if (is_viewer_eligible) {
    return (
      <div
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent ${className}`.trim()}
      >
        <UserCheck className="size-3.5 shrink-0" aria-hidden />
        <span className="font-semibold">Your action required</span>
        <span className="opacity-70" aria-hidden>
          ·
        </span>
        <span>{action_label}</span>
      </div>
    );
  }

  if (total_eligible_count === 0) {
    return (
      <div
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-warning/35 bg-warning/10 px-2.5 py-1 text-[11px] font-medium text-warning ${className}`.trim()}
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        <span>No eligible {roleSummary} assigned in this branch</span>
      </div>
    );
  }

  const visibleUsers = eligible_users.slice(0, 2);
  const overflowCount = Math.max(0, total_eligible_count - visibleUsers.length);
  const fullListTitle = eligible_users
    .map((u) => `${u.full_name} (${u.role_label})`)
    .join(", ");

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-line/80 bg-surface px-2.5 py-1 text-[11px] text-ink ${className}`.trim()}
      title={fullListTitle || undefined}
    >
      <Users className="size-3.5 shrink-0 text-muted" aria-hidden />
      <span className="text-muted">Waiting for</span>
      <span className="font-semibold text-ink">{roleSummary}</span>
      {visibleUsers.length > 0 ? (
        <>
          <span className="text-muted" aria-hidden>
            ·
          </span>
          <span className="text-ink">
            {visibleUsers.map((u) => u.full_name).join(", ")}
          </span>
          {overflowCount > 0 ? (
            <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
              +{overflowCount}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
