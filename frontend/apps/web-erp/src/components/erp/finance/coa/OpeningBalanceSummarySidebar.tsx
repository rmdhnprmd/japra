"use client";

import { Scale, Send } from "lucide-react";
import type { FinanceLedgerTotals } from "@/components/erp/finance/useFinanceLedgerLines";
import type { OpeningBalanceInputMode } from "@/components/erp/finance/coa/useCreateOpeningBalance";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface OpeningBalanceSummarySidebarProps {
  branchName: string;
  postingDate: string;
  mode: OpeningBalanceInputMode;
  lineCount: number;
  csvRowCount: number;
  totals: FinanceLedgerTotals;
  submitting: boolean;
  hasCoas: boolean;
}

export function OpeningBalanceSummarySidebar({
  branchName,
  postingDate,
  mode,
  lineCount,
  csvRowCount,
  totals,
  submitting,
  hasCoas,
}: OpeningBalanceSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={Scale}
      title="Opening Balance Summary"
      rows={[
        {
          label: "Branch",
          value: branchName,
        },
        {
          label: "Posting Date",
          mono: true,
          value: formatDateId(postingDate),
        },
        {
          label: "Input Mode",
          value: mode === "manual" ? "Manual Lines" : "Bulk CSV",
        },
        {
          label: "Entry Count",
          mono: true,
          value:
            mode === "manual"
              ? `${lineCount} ${lineCount === 1 ? "line" : "lines"}`
              : `${csvRowCount} CSV ${csvRowCount === 1 ? "row" : "rows"}`,
        },
        ...(mode === "manual"
          ? [
              {
                label: "Total Debit",
                mono: true,
                value: formatIdr(totals.debit),
              },
              {
                label: "Total Credit",
                mono: true,
                value: formatIdr(totals.credit),
              },
            ]
          : []),
      ]}
      totalSection={
        mode === "manual" ? (
          <div className="flex items-center justify-between text-sm font-semibold text-ink">
            <span>3999 Equity Offset</span>
            <span className="font-mono">
              {totals.offsetSide === "BALANCED"
                ? "Rp 0"
                : `${totals.offsetSide === "CREDIT" ? "Cr" : "Dr"} ${formatIdr(totals.offsetAmount)}`}
            </span>
          </div>
        ) : undefined
      }
      cancelHref="/finance/coa"
      actions={
        <ErpButton
          type="submit"
          variant="cta"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting || (mode === "manual" && !hasCoas)}
          className="gap-2"
        >
          <Send className="size-3.5" aria-hidden />
          <span>
            {submitting ? "Submitting..." : "Submit Opening Balance"}
          </span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={Scale} title="Auto-Balance & Tier 2 Approval">
          Any difference between total debits and credits is automatically balanced
          against <span className="font-mono">3999 Opening Balance Equity</span> and
          routed to Tier 2 Approval before posting to the general ledger.
        </ErpFormAsideNotice>
      }
    />
  );
}
