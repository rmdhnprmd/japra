"use client";

import { ArrowLeftRight, Building2, Landmark, Plus, Wallet } from "lucide-react";
import {
  CASH_BANK_ACCOUNT_TYPE_META,
  type CashBankAccountFormValues,
  type CashBankAccountType,
} from "@/components/erp/finance/cash-bank/cashBankAccountFormUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

const ACCOUNT_TYPE_ICON: Record<CashBankAccountType, typeof Landmark> = {
  BANK: Landmark,
  CASH: Wallet,
  XENDIT_CLEARING: ArrowLeftRight,
};

interface CashBankAccountSummarySidebarProps {
  branchName: string;
  branchCode?: string | null;
  isBranchSelected: boolean;
  values: CashBankAccountFormValues;
  parsedOpeningBalance: number;
  submitting: boolean;
}

/**
 * Live sticky dossier rail previewing the Cash/Bank account configuration before creation.
 */
export function CashBankAccountSummarySidebar({
  branchName,
  branchCode,
  isBranchSelected,
  values,
  parsedOpeningBalance,
  submitting,
}: CashBankAccountSummarySidebarProps) {
  const typeMeta = CASH_BANK_ACCOUNT_TYPE_META[values.accountType];
  const TypeIcon = ACCOUNT_TYPE_ICON[values.accountType];

  const trimmedName = values.name.trim();
  const trimmedBank = values.bankName.trim();
  const trimmedNumber = values.accountNumber.trim();
  const trimmedCoa = values.coaCode.trim();

  const subtitle = [
    typeMeta.label,
    typeMeta.showsInstitution && trimmedBank ? trimmedBank : null,
    branchCode || branchName || null,
  ]
    .filter(Boolean)
    .join(" · ");

  const requiredChecks = [
    Boolean(trimmedName),
    isBranchSelected,
    Number.isFinite(parsedOpeningBalance) && parsedOpeningBalance >= 0,
  ];
  const completedRequired = requiredChecks.filter(Boolean).length;
  const isReady = completedRequired === requiredChecks.length;

  const rows: ErpDossierSpecRow[] = [
    {
      label: "Branch",
      value: branchName || "—",
    },
    {
      label: "Account Type",
      value: typeMeta.label,
    },
    ...(typeMeta.showsInstitution
      ? [
          {
            label: typeMeta.bankLabel,
            value: trimmedBank || "—",
          },
          {
            label:
              values.accountType === "XENDIT_CLEARING"
                ? "Reference"
                : "Account No.",
            value: trimmedNumber || "—",
            mono: true,
          },
        ]
      : []),
    {
      label: "COA Override",
      value: trimmedCoa || "Auto",
      mono: true,
    },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <TypeIcon className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      }
      entityName={trimmedName}
      untitledLabel="Untitled Account"
      subtitle={subtitle}
      ready={isReady}
      readyText="Ready to create"
      completedRequired={completedRequired}
      totalRequired={requiredChecks.length}
      highlight={
        <>
          <p className="text-[11.5px] font-medium text-muted">
            Opening Balance
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {formatIdr(parsedOpeningBalance)}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            Ledger COA:{" "}
            <span className="font-mono font-medium text-ink">
              {trimmedCoa || "Auto-assigned"}
            </span>
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: Building2,
        title: "Ledger Integration",
        description:
          "Linked to your Chart of Accounts and immediately available for disbursements, receipts, and bank statement reconciliations.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-4" aria-hidden />
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
        </ErpButton>
      }
      cancelHref="/finance/cash-bank"
      cancelLabel="Discard & Return to Cash & Bank"
    />
  );
}
