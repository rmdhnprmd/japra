"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { FileCheck2, Landmark, Scale, Wallet } from "lucide-react";
import {
  RECONCILIATION_VARIANCE_TOLERANCE,
  formatSignedIdr,
  type ReconciliationReadiness,
} from "@/components/erp/finance/cash-bank/bankReconciliationFormUtils";
import {
  maskAccountNumber,
  pluralize,
} from "@/components/erp/finance/cash-bank/cashBankUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface BankReconciliationSummarySidebarProps {
  selectedAccount: CashBankAccountDto | null;
  statementDate: string;
  lineCount: number;
  totalDebit: number;
  totalCredit: number;
  parsedEndingBalance: number | null;
  estimatedDifference: number | null;
  readiness: ReconciliationReadiness;
  submitting: boolean;
  hasAccounts: boolean;
}

function renderAccountIcon(account: CashBankAccountDto | null) {
  if (!account) {
    return <Scale className="size-4" strokeWidth={1.75} aria-hidden />;
  }
  return account.account_type === "CASH" ? (
    <Wallet className="size-4" strokeWidth={1.75} aria-hidden />
  ) : (
    <Landmark className="size-4" strokeWidth={1.75} aria-hidden />
  );
}

/**
 * Live sticky dossier rail previewing statement variance, totals, and readiness
 * before creating a bank reconciliation draft.
 */
export function BankReconciliationSummarySidebar({
  selectedAccount,
  statementDate,
  lineCount,
  totalDebit,
  totalCredit,
  parsedEndingBalance,
  estimatedDifference,
  readiness,
  submitting,
  hasAccounts,
}: BankReconciliationSummarySidebarProps) {
  const maskedNumber = selectedAccount
    ? maskAccountNumber(selectedAccount.account_number)
    : null;

  const subtitle = [
    selectedAccount?.coa_code,
    maskedNumber,
    formatDateId(statementDate),
  ]
    .filter(Boolean)
    .join(" · ");

  const hasVariance =
    estimatedDifference !== null &&
    Math.abs(estimatedDifference) >= RECONCILIATION_VARIANCE_TOLERANCE;
  const isBalanced = estimatedDifference !== null && !hasVariance;

  const rows: ErpDossierSpecRow[] = [
    {
      label: "Statement Date",
      value: formatDateId(statementDate),
      mono: true,
    },
    {
      label: "Book Balance",
      value: selectedAccount ? formatIdr(selectedAccount.balance) : "—",
      mono: true,
    },
    {
      label: "Statement Ending",
      value:
        parsedEndingBalance !== null ? formatIdr(parsedEndingBalance) : "—",
      mono: true,
    },
    {
      label: "Statement Lines",
      value: pluralize(lineCount, "line"),
      mono: true,
    },
    {
      label: "Total Debits",
      value: formatIdr(totalDebit),
      mono: true,
    },
    {
      label: "Total Credits",
      value: formatIdr(totalCredit),
      mono: true,
    },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          {renderAccountIcon(selectedAccount)}
        </span>
      }
      entityName={selectedAccount?.name ?? ""}
      untitledLabel="Select an Account"
      subtitle={subtitle}
      statusLabel="Draft Readiness"
      ready={readiness.isReady}
      readyText="Ready to create"
      completedRequired={readiness.completedRequired}
      totalRequired={readiness.totalRequired}
      highlight={
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-muted">
              Estimated Variance
            </p>
            {estimatedDifference !== null ? (
              <ErpStatusBadge
                tone={isBalanced ? "mint" : "peach"}
                mono={false}
                className="px-2 py-0.5 text-[10px]"
              >
                {isBalanced ? "Balanced" : "Variance"}
              </ErpStatusBadge>
            ) : null}
          </div>
          <p
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              estimatedDifference === null
                ? "text-muted"
                : isBalanced
                  ? "text-[var(--tint-ink-mint)]"
                  : "text-warning-ink",
            )}
          >
            {estimatedDifference !== null
              ? formatSignedIdr(estimatedDifference)
              : "—"}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {selectedAccount && parsedEndingBalance !== null ? (
              <>
                Statement{" "}
                <span className="font-mono font-medium text-ink tabular-nums">
                  {formatIdr(parsedEndingBalance)}
                </span>{" "}
                vs Book{" "}
                <span className="font-mono font-medium text-ink tabular-nums">
                  {formatIdr(selectedAccount.balance)}
                </span>
              </>
            ) : (
              "Enter statement ending balance to preview variance."
            )}
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: FileCheck2,
        title: "Reconciliation Flow",
        description:
          "Saving creates a draft statement. From Cash & Bank overview you can match lines and either reconcile directly or escalate any variance to the Approval Inbox.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting || !hasAccounts}
          className="gap-2"
        >
          <Scale className="size-4" aria-hidden />
          <span>
            {submitting
              ? "Creating Statement Draft..."
              : "Create Statement Draft"}
          </span>
        </ErpButton>
      }
      cancelHref="/finance/cash-bank"
      cancelLabel="Discard & Return to Cash & Bank"
    />
  );
}
