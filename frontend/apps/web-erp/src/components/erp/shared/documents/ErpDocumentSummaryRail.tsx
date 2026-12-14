"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import type { LucideIcon } from "lucide-react";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpDocumentSummarySpecRow {
  label: string;
  value: string;
  mono?: boolean;
  avatar?: {
    src?: string | null;
    name: string;
  };
}

export interface ErpDocumentSummaryAction {
  icon: LucideIcon;
  label: string;
  pendingLabel: string;
  isPending: boolean;
  onClick?: () => void;
}

export interface ErpDocumentSummaryBreakdownRow {
  label: string;
  value: string;
  tone?: "default" | "muted" | "positive" | "danger" | "warning";
}

export interface ErpDocumentSummaryTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface ErpDocumentSummaryGovernance {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
}

interface ErpDocumentSummaryRailProps {
  title: string;
  statusLabel?: string;
  ready: boolean;
  readyText?: string;
  draftText?: string;
  totalLabel?: string;
  totals: ErpDocumentSummaryTotals;
  breakdownRows?: ReadonlyArray<ErpDocumentSummaryBreakdownRow>;
  itemsSummary: string;
  rows: ReadonlyArray<ErpDocumentSummarySpecRow>;
  signatureUser?: WorkspaceContextDto["user"];
  signatureTitle?: string;
  signatureMissingDescription?: string;
  governance?: ErpDocumentSummaryGovernance;
  primaryAction: ErpDocumentSummaryAction;
  secondaryAction?: ErpDocumentSummaryAction;
  canSubmit: boolean;
  submitting: boolean;
  cancelHref: string;
  cancelLabel?: string;
  extraContent?: ReactNode;
  className?: string;
}

const BREAKDOWN_TONE_CLASSES: Record<
  NonNullable<ErpDocumentSummaryBreakdownRow["tone"]>,
  string
> = {
  default: "text-ink",
  muted: "font-normal text-muted",
  positive: "text-[var(--tint-ink-mint)]",
  danger: "text-danger-ink",
  warning: "text-warning-ink",
};

/**
 * Reusable Quiet Luxury right-hand sticky summary rail for transactional `/create`
 * sheets (Quotation, Sales Order, Invoice, Credit Note, Purchase Order, GRN).
 * Matches `ErpDossierRail` with hairline dividers, subtle surface tint, and zero nested cards.
 */
export function ErpDocumentSummaryRail({
  title,
  statusLabel = "Document Status",
  ready,
  readyText = "Ready to issue",
  draftText = "Draft",
  totalLabel = "Estimated Grand Total",
  totals,
  breakdownRows,
  itemsSummary,
  rows,
  signatureUser,
  signatureTitle = "Creator Digital Signature",
  signatureMissingDescription = "Set up your signature in Settings to attach it automatically to documents you create.",
  governance,
  primaryAction,
  secondaryAction,
  canSubmit,
  submitting,
  cancelHref,
  cancelLabel = "Cancel",
  extraContent,
  className,
}: ErpDocumentSummaryRailProps) {
  const PrimaryIcon = primaryAction.icon;
  const SecondaryIcon = secondaryAction?.icon;

  return (
    <aside
      className={cn(
        "flex min-w-0 flex-col border-t border-line bg-bg/55 px-5 py-6 sm:px-7 sm:py-7 lg:border-t-0 lg:border-l lg:px-7 lg:py-8",
        className,
      )}
    >
      <div className="flex flex-col lg:sticky lg:top-6">
        {/* Header & Live Readiness Status */}
        <div className="pb-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight text-ink">
              {title}
            </h2>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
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
              {ready ? readyText : draftText}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-muted">{statusLabel}</p>
        </div>

        {/* Grand Total & Financial Breakdown */}
        <div className="border-t border-line py-5">
          <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
          <p
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              totals.total < 0
                ? "text-danger"
                : "text-[var(--tint-ink-mint)]",
            )}
          >
            {formatIdr(totals.total)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted tabular-nums">
            {itemsSummary}
          </p>

          <dl className="mt-4 space-y-1.5 border-t border-line/70 pt-3.5 text-xs">
            {breakdownRows ? (
              breakdownRows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">{row.label}</dt>
                  <dd
                    className={cn(
                      "font-mono font-medium tabular-nums",
                      BREAKDOWN_TONE_CLASSES[row.tone ?? "default"],
                    )}
                  >
                    {row.value}
                  </dd>
                </div>
              ))
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {formatIdr(totals.subtotal)}
                  </dd>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted">Discount</dt>
                    <dd className="font-mono font-medium text-danger-ink tabular-nums">
                      −{formatIdr(totals.discount)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Estimated PPN</dt>
                  <dd className="font-mono font-medium text-ink tabular-nums">
                    {formatIdr(totals.tax)}
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>

        {/* Key-Value Document Metadata */}
        {rows.length > 0 ? (
          <dl className="space-y-2.5 border-t border-line py-5 text-xs">
            {rows.map((row) => (
              <div
                key={row.label}
                className={cn(
                  "flex justify-between gap-4",
                  row.avatar ? "items-center" : "items-baseline",
                )}
              >
                <dt className="shrink-0 text-muted">{row.label}</dt>
                <dd
                  className={cn(
                    "flex min-w-0 items-center justify-end gap-1.5 text-right font-medium text-ink",
                    row.mono && "font-mono text-[11.5px] tabular-nums",
                    (row.value === "—" || row.value === "Not selected") &&
                      "font-normal text-muted",
                  )}
                  title={
                    row.value !== "—" && row.value !== "Not selected"
                      ? row.value
                      : undefined
                  }
                >
                  {row.avatar ? (
                    <ErpUserAvatar
                      src={row.avatar.src}
                      name={row.avatar.name}
                      size="xs"
                    />
                  ) : null}
                  <span className="truncate">{row.value}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {/* Optional Unboxed Creator Digital Signature */}
        {signatureUser?.requires_signature ? (
          <div className="border-t border-line py-5">
            {signatureUser.has_signature && signatureUser.signature_data_url ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-ink">
                    {signatureTitle}
                  </span>
                  <ErpStatusBadge
                    tone="mint"
                    className="px-2 text-[9.5px] font-medium"
                  >
                    Auto-Attached
                  </ErpStatusBadge>
                </div>
                <div className="flex h-12 items-center justify-center rounded-lg border border-line bg-white px-2 py-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={signatureUser.signature_data_url}
                    alt="Your signature"
                    className="max-h-9 max-w-full object-contain"
                  />
                </div>
              </div>
            ) : (
              <ErpGovernanceNote
                icon={ShieldAlert}
                tone="warning"
                title="Digital signature not set"
              >
                <p>{signatureMissingDescription}</p>
                <Link
                  href="/profile/security?tab=signature"
                  className="mt-1 inline-block font-medium text-accent hover:underline"
                >
                  Set Up Signature in Settings →
                </Link>
              </ErpGovernanceNote>
            )}
          </div>
        ) : null}

        {extraContent ? (
          <div className="border-t border-line py-5">{extraContent}</div>
        ) : null}

        {/* Optional Unboxed Governance / Flow Note */}
        {governance ? (
          <div className="border-t border-line py-5">
            <ErpGovernanceNote
              icon={governance.icon}
              tone="accent"
              title={governance.title}
            >
              {governance.description}
            </ErpGovernanceNote>
          </div>
        ) : null}

        {/* Action Footer */}
        <div className="space-y-2.5 border-t border-line pt-6">
          <ErpButton
            type="submit"
            size="lg"
            rounded="xl"
            fullWidth
            disabled={submitting || !canSubmit}
            onClick={primaryAction.onClick}
            className="gap-2"
          >
            <PrimaryIcon className="size-3.5" aria-hidden />
            <span>
              {primaryAction.isPending
                ? primaryAction.pendingLabel
                : primaryAction.label}
            </span>
          </ErpButton>

          {secondaryAction && SecondaryIcon ? (
            <ErpButton
              type="submit"
              variant="secondary"
              size="lg"
              rounded="xl"
              fullWidth
              disabled={submitting || !canSubmit}
              onClick={secondaryAction.onClick}
              className="gap-2 bg-surface font-semibold"
            >
              <SecondaryIcon className="size-3.5 text-muted" aria-hidden />
              <span>
                {secondaryAction.isPending
                  ? secondaryAction.pendingLabel
                  : secondaryAction.label}
              </span>
            </ErpButton>
          ) : null}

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
