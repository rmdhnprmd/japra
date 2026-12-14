"use client";

import { Scale, Send } from "lucide-react";
import {
  COA_ROUTES,
  pluralize,
} from "@/components/erp/finance/coa/coaUtils";
import {
  OPENING_BALANCE_EQUITY_CODE,
  type OpeningBalanceInputMode,
  type OpeningBalanceReadiness,
} from "@/components/erp/finance/coa/openingBalanceFormUtils";
import type { FinanceLedgerTotals } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceSummarySidebarProps {
  branchLabel: string | null;
  postingDate: string;
  description: string;
  mode: OpeningBalanceInputMode;
  lineCount: number;
  csvRowCount: number;
  totals: FinanceLedgerTotals;
  readiness: OpeningBalanceReadiness;
  submitting: boolean;
  hasCoas: boolean;
}

/**
 * Live sticky dossier rail previewing auto-balance equity offset, entry totals,
 * and submission readiness for an opening balance batch.
 */
export function OpeningBalanceSummarySidebar({
  branchLabel,
  postingDate,
  description,
  mode,
  lineCount,
  csvRowCount,
  totals,
  readiness,
  submitting,
  hasCoas,
}: OpeningBalanceSummarySidebarProps) {
  const hasAmounts = totals.debit > 0 || totals.credit > 0;
  const hasOffset = hasAmounts && totals.offsetSide !== "BALANCED";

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
      label: "Input Mode",
      value: mode === "manual" ? "Manual Lines" : "Bulk CSV",
    },
    {
      label: "Entries",
      value:
        mode === "manual"
          ? pluralize(lineCount, "line")
          : pluralize(csvRowCount, "CSV row"),
      mono: true,
    },
    ...(mode === "manual"
      ? [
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
        ]
      : []),
  ];

  const manualBadgeTone = totals.isBalanced
    ? "mint"
    : hasOffset
      ? "sky"
      : "neutral";
  const manualBadgeLabel = totals.isBalanced
    ? "Balanced"
    : hasOffset
      ? "Auto-Offset"
      : "Draft";

  const csvReady = csvRowCount > 0;
  const csvBadgeTone = csvReady ? "mint" : "neutral";
  const csvBadgeLabel = csvReady ? "Ready" : "Empty";

  const offsetValue = totals.isBalanced
    ? formatIdr(0)
    : hasOffset
      ? `${totals.offsetSide === "CREDIT" ? "Cr" : "Dr"} ${formatIdr(totals.offsetAmount)}`
      : formatIdr(0);

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <Scale className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      }
      entityName={description}
      untitledLabel="Untitled Opening Balance"
      subtitle={subtitle}
      statusLabel="Submission Readiness"
      ready={readiness.isReady}
      readyText="Ready to submit"
      completedRequired={readiness.completedRequired}
      totalRequired={readiness.totalRequired}
      highlight={
        mode === "manual" ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-medium text-muted">
                {OPENING_BALANCE_EQUITY_CODE} Equity Offset
              </p>
              <ErpStatusBadge
                tone={manualBadgeTone}
                mono={false}
                className="px-2 py-0.5 text-[10px]"
              >
                {manualBadgeLabel}
              </ErpStatusBadge>
            </div>
            <p
              className={cn(
                "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
                totals.isBalanced
                  ? "text-[var(--tint-ink-mint)]"
                  : hasOffset
                    ? "text-ink"
                    : "text-muted",
              )}
            >
              {offsetValue}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              {hasAmounts ? (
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
              ) : (
                "Enter account balances to preview equity offset."
              )}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-medium text-muted">
                Bulk CSV Import
              </p>
              <ErpStatusBadge
                tone={csvBadgeTone}
                mono={false}
                className="px-2 py-0.5 text-[10px]"
              >
                {csvBadgeLabel}
              </ErpStatusBadge>
            </div>
            <p
              className={cn(
                "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
                csvReady ? "text-[var(--tint-ink-mint)]" : "text-muted",
              )}
            >
              {pluralize(csvRowCount, "row")}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              {csvReady ? (
                <>
                  Parsed from CSV · Auto-offsets to{" "}
                  <span className="font-mono font-medium text-ink">
                    {OPENING_BALANCE_EQUITY_CODE}
                  </span>
                  .
                </>
              ) : (
                "Paste CSV lines to validate and queue import."
              )}
            </p>
          </>
        )
      }
      rows={rows}
      governanceNote={{
        icon: Scale,
        title: "Auto-Balance & Tier 2 Approval",
        description: (
          <>
            Any difference between total debits and credits is automatically
            balanced against{" "}
            <span className="font-mono text-ink">
              {OPENING_BALANCE_EQUITY_CODE} Opening Balance Equity
            </span>{" "}
            and routed to Tier 2 Approval before posting to the general ledger.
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
          disabled={submitting || (mode === "manual" && !hasCoas)}
          className="gap-2"
        >
          <Send className="size-4" aria-hidden />
          <span>
            {submitting ? "Submitting..." : "Submit Opening Balance"}
          </span>
        </ErpButton>
      }
      cancelHref={COA_ROUTES.list}
      cancelLabel="Discard & Return to Chart of Accounts"
    />
  );
}
