"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { cn } from "@/lib/utils";
import {
  SummaryMetadataRowsSection,
  SummarySignatureSection,
  SummaryTotalsSection,
  type ErpDocumentSummaryAction,
  type ErpDocumentSummaryBreakdownRow,
  type ErpDocumentSummaryGovernance,
  type ErpDocumentSummarySpecRow,
  type ErpDocumentSummaryTotals,
} from "./ErpDocumentSummaryRailSections";

export type {
  ErpDocumentSummaryAction,
  ErpDocumentSummaryBreakdownRow,
  ErpDocumentSummaryGovernance,
  ErpDocumentSummarySpecRow,
  ErpDocumentSummaryTotals,
};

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

        <SummaryTotalsSection
          totalLabel={totalLabel}
          totals={totals}
          breakdownRows={breakdownRows}
          itemsSummary={itemsSummary}
        />

        <SummaryMetadataRowsSection rows={rows} />

        <SummarySignatureSection
          signatureUser={signatureUser}
          signatureTitle={signatureTitle}
          signatureMissingDescription={signatureMissingDescription}
        />

        {extraContent ? (
          <div className="border-t border-line py-5">{extraContent}</div>
        ) : null}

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
