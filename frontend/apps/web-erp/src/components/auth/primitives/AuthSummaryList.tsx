"use client";

import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { cn } from "@/lib/utils";
import { AuthFormHeader } from "./AuthFormHeader";

/** Mint status pill displayed on post-login and post-signup summary cards. */
export function AuthStatusPill({ label }: { label: string }) {
  return (
    <StatusBadge tone="mint" mono={false} className="gap-1.5 text-[11px]">
      <CheckCircle2 className="size-3.5" aria-hidden />
      {label}
    </StatusBadge>
  );
}

/** Shared status-card header with mint status pill, monospace meta label, and compact heading. */
export function AuthStatusCardHeader({
  statusLabel,
  metaLabel,
  title,
  description,
}: {
  statusLabel: string;
  metaLabel: string;
  title: string;
  description: string;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <AuthStatusPill label={statusLabel} />
        <span className="font-mono text-[10.5px] text-muted">{metaLabel}</span>
      </div>
      <AuthFormHeader size="sm" title={title} description={description} />
    </>
  );
}

export interface AuthSummaryRow {
  label: string;
  value: ReactNode;
  valueClassName?: string;
  dividerTop?: boolean;
}

interface AuthSummaryListProps {
  rows: ReadonlyArray<AuthSummaryRow>;
  className?: string;
}

/** Key-value summary block shared across auth handoff and session cards. */
export function AuthSummaryList({ rows, className }: AuthSummaryListProps) {
  return (
    <dl
      className={cn(
        "space-y-2 rounded-lg border border-line bg-bg/60 p-3.5 text-[12px]",
        className,
      )}
    >
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "flex items-start justify-between gap-3",
            row.dividerTop && "border-t border-line pt-2",
          )}
        >
          <dt className="shrink-0 text-muted">{row.label}</dt>
          <dd className={cn("min-w-0 text-right text-ink", row.valueClassName)}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
