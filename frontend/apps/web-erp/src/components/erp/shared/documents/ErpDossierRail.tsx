"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";

export interface ErpDossierSpecRow {
  label: string;
  value: string;
  mono?: boolean;
}

export interface ErpDossierGovernanceNote {
  icon?: LucideIcon;
  title: string;
  description: ReactNode;
}

interface ErpDossierRailProps {
  entityName: string;
  untitledLabel: string;
  leadingVisual?: ReactNode;
  avatarSrc?: string | null;
  avatarFallbackName?: string;
  subtitle?: string;
  statusLabel?: string;
  ready: boolean;
  readyText?: string;
  completedRequired?: number;
  totalRequired?: number;
  draftText?: string;
  highlight?: ReactNode;
  rows: ErpDossierSpecRow[];
  governanceNote?: ErpDossierGovernanceNote;
  submitAction: ReactNode;
  cancelHref: string;
  cancelLabel: string;
  className?: string;
}

/**
 * Reusable right-hand sticky dossier rail for master-record `/create` sheets
 * (e.g. Customer, Supplier). Separated by a single vertical hairline with a subtle
 * surface tint—no nested cards.
 */
export function ErpDossierRail({
  entityName,
  untitledLabel,
  leadingVisual,
  avatarSrc = null,
  avatarFallbackName,
  subtitle,
  statusLabel = "Registration Status",
  ready,
  readyText = "Ready to register",
  completedRequired,
  totalRequired,
  draftText,
  highlight,
  rows,
  governanceNote,
  submitAction,
  cancelHref,
  cancelLabel,
  className,
}: ErpDossierRailProps) {
  const trimmedName = entityName.trim();
  const resolvedDraftText =
    draftText ??
    (typeof completedRequired === "number" && typeof totalRequired === "number"
      ? `Draft · ${completedRequired}/${totalRequired} required`
      : "Draft");

  const GovernanceIcon = governanceNote?.icon;

  return (
    <aside
      className={cn(
        "flex min-w-0 flex-col border-t border-line bg-bg/55 px-5 py-6 sm:px-7 sm:py-7 lg:border-t-0 lg:border-l lg:px-7 lg:py-8",
        className,
      )}
    >
      <div className="flex flex-1 flex-col lg:sticky lg:top-6">
        {/* Live Entity Dossier Header */}
        <div className="pb-6">
          <div className="flex items-start gap-3.5">
            {leadingVisual ?? (
              <ErpUserAvatar
                src={avatarSrc}
                name={trimmedName || avatarFallbackName || untitledLabel}
                size="md"
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "truncate text-[15px] font-semibold tracking-tight",
                  trimmedName ? "text-ink" : "text-muted",
                )}
              >
                {trimmedName || untitledLabel}
              </p>
              {subtitle ? (
                <p className="mt-0.5 truncate font-mono text-[11.5px] text-muted">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted">
              {statusLabel}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                ready
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-line bg-surface text-muted",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  ready ? "bg-emerald-500" : "bg-muted/60",
                )}
                aria-hidden
              />
              {ready ? readyText : resolvedDraftText}
            </span>
          </div>
        </div>

        {/* Optional Prominent KPI / Commercial Highlight */}
        {highlight ? (
          <div className="border-t border-line py-6">{highlight}</div>
        ) : null}

        {/* Key-Value Specification List */}
        {rows.length > 0 ? (
          <dl className="space-y-2.5 border-t border-line py-6 text-xs">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="shrink-0 text-muted">{row.label}</dt>
                <dd
                  className={cn(
                    "min-w-0 truncate text-right font-medium text-ink",
                    row.mono && "font-mono text-[11.5px]",
                    row.value === "—" && "font-normal text-muted",
                  )}
                  title={row.value !== "—" ? row.value : undefined}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {/* Optional Unboxed Governance Note */}
        {governanceNote ? (
          <div className="border-t border-line py-5">
            <div className="flex items-start gap-2.5">
              {GovernanceIcon ? (
                <GovernanceIcon
                  className="mt-0.5 size-4 shrink-0 text-accent"
                  aria-hidden
                />
              ) : null}
              <div className="space-y-1 text-[11.5px] leading-relaxed text-muted">
                <p className="font-medium text-ink">{governanceNote.title}</p>
                <p>{governanceNote.description}</p>
              </div>
            </div>
          </div>
        ) : null}

        {/* Action Footer */}
        <div className="mt-auto space-y-2.5 border-t border-line pt-6">
          {submitAction}

          <Link
            href={cancelHref}
            className="block w-full rounded-lg py-2 text-center text-xs font-medium text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {cancelLabel}
          </Link>
        </div>
      </div>
    </aside>
  );
}
