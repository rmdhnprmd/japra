"use client";

import { BookOpen, Scale, Send } from "lucide-react";
import {
  JOURNAL_ROUTES,
  pluralize,
} from "@/components/erp/finance/journals/journalUtils";
import type { ManualJournalReadiness } from "@/components/erp/finance/journals/manualJournalFormUtils";
import type { FinanceLedgerTotals } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface ManualJournalSummarySidebarProps {
  branchLabel: string | null;
  postingDate: string;
  description: string;
  lineCount: number;
  totals: FinanceLedgerTotals;
  readiness: ManualJournalReadiness;
  submitting: boolean;
  hasCoas: boolean;
  hasDuplicateSingleCoa: boolean;
}

/**
 * Live sticky dossier rail previewing balance status, debit/credit totals,
 * and submission readiness for a manual journal entry.
 */
export function ManualJournalSummarySidebar({
  branchLabel,
  postingDate,
  description,
  lineCount,
  totals,
  readiness,
  submitting,
  hasCoas,
  hasDuplicateSingleCoa,
}: ManualJournalSummarySidebarProps) {
  const hasAmounts = totals.debit > 0 || totals.credit > 0;
  const isOutOfBalance = hasAmounts && !totals.isBalanced;

  const subtitle = [branchLabel, formatDateId(postingDate)]
    .filter(Boolean)
    .join(" · ");

  const rows: ErpDossierSpecRow[] = [
    ...(branchLabel
      ? [
          {
            label: "Branch",
            value: branchLabel,
          },
        ]
      : []),
    {
      label: "Posting Date",
      value: formatDateId(postingDate),
      mono: true,
    },
    {
      label: "Journal Lines",
      value: pluralize(lineCount, "line"),
      mono: true,
    },
    {
      label: "Distinct Accounts",
      value: pluralize(totals.distinctCoaCount, "account"),
      mono: true,
    },
    {
      label: "Total Debit",
      value: formatIdr(totals.debit),
      mono: true,
    },
    {
      label: "Total Credit",
      value: formatIdr(totals.credit),
      mono: true,
    },
  ];

  const badgeTone = totals.isBalanced
    ? "mint"
    : isOutOfBalance
      ? "peach"
      : "neutral";
  const badgeLabel = totals.isBalanced
    ? "Balanced"
    : isOutOfBalance
      ? "Out of Balance"
      : "Draft";

  const highlightAmount = totals.isBalanced
    ? formatIdr(totals.debit)
    : isOutOfBalance
      ? formatIdr(totals.difference)
      : formatIdr(0);

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <Scale className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      }
      entityName={description}
      untitledLabel="Untitled Manual Journal"
      subtitle={subtitle}
      statusLabel="Entry Readiness"
      ready={readiness.isReady}
      readyText="Ready to submit"
      completedRequired={readiness.completedRequired}
      totalRequired={readiness.totalRequired}
      highlight={
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-muted">
              Journal Balance
            </p>
            <ErpStatusBadge
              tone={badgeTone}
              mono={false}
              className="px-2 py-0.5 text-[10px]"
            >
              {badgeLabel}
            </ErpStatusBadge>
          </div>
          <p
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              totals.isBalanced
                ? "text-[var(--tint-ink-mint)]"
                : isOutOfBalance
                  ? "text-[var(--tint-ink-peach)]"
                  : "text-muted",
            )}
          >
            {highlightAmount}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {totals.isBalanced ? (
              <>
                Debit{" "}
                <span className="font-mono font-medium text-ink tabular-nums">
                  {formatIdr(totals.debit)}
                </span>{" "}
                · Credit{" "}
                <span className="font-mono font-medium text-ink tabular-nums">
                  {formatIdr(totals.credit)}
                </span>
              </>
            ) : isOutOfBalance ? (
              <>
                Needs{" "}
                <span className="font-mono font-medium text-ink tabular-nums">
                  {formatIdr(totals.difference)}
                </span>{" "}
                more on {totals.offsetSide === "CREDIT" ? "Credit" : "Debit"}
              </>
            ) : (
              "Enter debit and credit lines to preview balance."
            )}
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: BookOpen,
        title: "Approval Gated Posting",
        description: (
          <>
            Manual journals are routed to the{" "}
            <span className="font-mono text-ink">
              Approval Inbox (MANUAL_JOURNAL)
            </span>{" "}
            and posted to the immutable General Ledger once approved.
          </>
        ),
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={
            submitting ||
            !hasCoas ||
            !totals.isBalanced ||
            hasDuplicateSingleCoa
          }
          className="gap-2"
        >
          <Send className="size-4" aria-hidden />
          <span>
            {submitting
              ? "Submitting for Approval..."
              : "Submit Manual Journal"}
          </span>
        </ErpButton>
      }
      cancelHref={JOURNAL_ROUTES.list}
      cancelLabel="Discard & Return to Journals"
    />
  );
}
