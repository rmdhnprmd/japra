"use client";

import type { DocumentTraceResponsibilityDto } from "@japra/api-contract";
import { AlertTriangle, UserCheck, Users } from "lucide-react";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";

interface DocumentResponsibilityBadgeProps {
  responsibility: DocumentTraceResponsibilityDto;
  className?: string;
}

/**
 * Reusable presentational indicator showing who is responsible for the next action
 * on a Document Trace stage.
 * - Neutral waiting state renders inline without a nested card border.
 * - Viewer-eligible and missing-PIC states carry restrained semantic emphasis.
 */
export function DocumentResponsibilityBadge({
  responsibility,
  className,
}: DocumentResponsibilityBadgeProps) {
  const {
    action_label,
    role_labels,
    eligible_users,
    total_eligible_count,
    is_viewer_eligible,
    sod_restricted,
  } = responsibility;

  const roleSummary = role_labels.length > 0 ? role_labels.join(" / ") : "Assigned Staff";

  if (is_viewer_eligible) {
    return (
      <span
        className={cn(
          "inline-flex flex-wrap items-center gap-1.5 rounded-md border border-accent/25 bg-accent/[0.06] px-2 py-0.5 text-xs leading-snug text-accent",
          className,
        )}
      >
        <UserCheck className="size-3.5 shrink-0" aria-hidden />
        <span className="font-medium">Your action required</span>
        <span className="opacity-60" aria-hidden>
          ·
        </span>
        <span className="text-ink/85">{action_label}</span>
      </span>
    );
  }

  if (total_eligible_count === 0) {
    return (
      <span
        className={cn(
          "inline-flex flex-wrap items-center gap-1.5 text-xs font-medium leading-snug text-warning",
          className,
        )}
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
        <span>
          {sod_restricted
            ? `No independent ${roleSummary} available due to SoD — escalate if needed`
            : `No eligible ${roleSummary} assigned in this branch`}
        </span>
      </span>
    );
  }

  const visibleUsers = eligible_users.slice(0, 2);
  const overflowCount = Math.max(0, total_eligible_count - visibleUsers.length);
  const fullListTitle = eligible_users
    .map((u) => `${u.full_name} (${u.role_label})`)
    .join(", ");

  return (
    <span
      className={cn(
        "inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug text-muted",
        className,
      )}
      title={fullListTitle || undefined}
    >
      <Users className="size-3.5 shrink-0 text-muted/80" aria-hidden />
      <span>Waiting for</span>
      <span className="font-medium text-ink">{roleSummary}</span>
      {visibleUsers.length > 0 ? (
        <>
          <span className="text-muted/50" aria-hidden>
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center",
                visibleUsers.length > 1 && "-space-x-1.5",
              )}
            >
              {visibleUsers.map((user) => (
                <ErpUserAvatar
                  key={user.id}
                  src={user.avatar_data_url}
                  name={user.full_name}
                  size="xs"
                  className={visibleUsers.length > 1 ? "ring-1 ring-surface" : undefined}
                />
              ))}
            </span>
            <span className="text-ink/85">
              {visibleUsers.map((u) => u.full_name).join(", ")}
            </span>
          </span>
          {overflowCount > 0 ? (
            <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted">
              +{overflowCount}
            </span>
          ) : null}
        </>
      ) : null}
    </span>
  );
}
