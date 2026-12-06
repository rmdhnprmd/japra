"use client";

import { BookOpen, Scale, Send } from "lucide-react";
import type { FinanceLedgerTotals } from "@/components/erp/finance/useFinanceLedgerLines";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface ManualJournalSummarySidebarProps {
  branchLabel: string | null;
  postingDate: string;
  lineCount: number;
  totals: FinanceLedgerTotals;
  submitting: boolean;
  hasCoas: boolean;
  hasDuplicateSingleCoa: boolean;
}

export function ManualJournalSummarySidebar({
  branchLabel,
  postingDate,
  lineCount,
  totals,
  submitting,
  hasCoas,
  hasDuplicateSingleCoa,
}: ManualJournalSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={Scale}
      title="Journal Summary"
      rows={[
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
          mono: true,
          value: formatDateId(postingDate),
        },
        {
          label: "Journal Lines",
          mono: true,
          value: `${lineCount} lines`,
        },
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
      ]}
      totalSection={
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Balance Status</span>
            <span
              className={
                totals.isBalanced
                  ? "font-semibold text-success"
                  : "font-semibold text-warning"
              }
            >
              {totals.isBalanced ? "Balanced" : "Unbalanced"}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm font-semibold text-ink">
            <span>Difference</span>
            <span>{formatIdr(totals.difference)}</span>
          </div>
        </div>
      }
      cancelHref="/finance/journals"
      actions={
        <ErpButton
          type="submit"
          variant="cta"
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
          <Send className="size-3.5" aria-hidden />
          <span>
            {submitting
              ? "Submitting for Approval..."
              : "Submit Manual Journal"}
          </span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={BookOpen} title="Approval Gated Posting">
          Manual journals are routed to the{" "}
          <span className="font-mono text-ink">Approval Inbox (MANUAL_JOURNAL)</span>{" "}
          and posted to the immutable General Ledger once approved.
        </ErpFormAsideNotice>
      }
    />
  );
}
