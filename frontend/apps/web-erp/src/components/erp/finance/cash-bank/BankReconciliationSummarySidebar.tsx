"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { FileCheck2, Scale } from "lucide-react";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationSummarySidebarProps {
  selectedAccount: CashBankAccountDto | null;
  statementDate: string;
  lineCount: number;
  totalDebit: number;
  totalCredit: number;
  parsedEndingBalance: number | null;
  estimatedDifference: number | null;
  submitting: boolean;
  hasAccounts: boolean;
}

export function BankReconciliationSummarySidebar({
  selectedAccount,
  statementDate,
  lineCount,
  totalDebit,
  totalCredit,
  parsedEndingBalance,
  estimatedDifference,
  submitting,
  hasAccounts,
}: BankReconciliationSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={Scale}
      title="Reconciliation Summary"
      rows={[
        {
          label: "Account",
          value: selectedAccount ? selectedAccount.name : "Not selected",
        },
        {
          label: "Statement Date",
          mono: true,
          value: formatDateId(statementDate),
        },
        {
          label: "Book Balance",
          mono: true,
          value: selectedAccount ? formatIdr(selectedAccount.balance) : "—",
        },
        {
          label: "Statement Lines",
          mono: true,
          value: `${lineCount} ${lineCount === 1 ? "line" : "lines"}`,
        },
        {
          label: "Total Debits",
          mono: true,
          value: formatIdr(totalDebit),
        },
        {
          label: "Total Credits",
          mono: true,
          value: formatIdr(totalCredit),
        },
      ]}
      totalSection={
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Statement Ending</span>
            <span className="font-semibold text-ink">
              {parsedEndingBalance !== null &&
              !Number.isNaN(parsedEndingBalance)
                ? formatIdr(parsedEndingBalance)
                : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm font-semibold text-ink">
            <span>Est. Variance</span>
            <span>
              {estimatedDifference !== null
                ? formatIdr(estimatedDifference)
                : "—"}
            </span>
          </div>
        </div>
      }
      cancelHref="/finance/cash-bank"
      actions={
        <ErpButton
          type="submit"
          variant="cta"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting || !hasAccounts}
          className="gap-2"
        >
          <Scale className="size-3.5" aria-hidden />
          <span>
            {submitting
              ? "Creating Statement Draft..."
              : "Create Statement Draft"}
          </span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={FileCheck2} title="Reconciliation Flow">
          Saving creates a draft statement. From Cash &amp; Bank overview you can
          match lines and either reconcile directly or escalate any variance to
          the Approval Inbox.
        </ErpFormAsideNotice>
      }
    />
  );
}
