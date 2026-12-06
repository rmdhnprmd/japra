"use client";

import { Building2, Plus, Wallet } from "lucide-react";
import type { CashBankAccountType } from "@/components/erp/finance/cash-bank/CashBankAccountFormSection";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface CashBankAccountSummarySidebarProps {
  branchName: string;
  name: string;
  accountType: CashBankAccountType;
  bankName: string;
  accountNumber: string;
  coaCode: string;
  parsedOpeningBalance: number;
  submitting: boolean;
}

export function CashBankAccountSummarySidebar({
  branchName,
  name,
  accountType,
  bankName,
  accountNumber,
  coaCode,
  parsedOpeningBalance,
  submitting,
}: CashBankAccountSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={Wallet}
      title="Account Summary"
      rows={[
        {
          label: "Branch",
          value: branchName,
        },
        {
          label: "Account Name",
          value: name.trim() || "—",
        },
        {
          label: "Type",
          value: formatEnumLabel(accountType),
        },
        {
          label: "Bank",
          value: bankName.trim() || "—",
        },
        {
          label: "Account No.",
          mono: true,
          value: accountNumber.trim() || "—",
        },
        {
          label: "COA Override",
          mono: true,
          value: coaCode.trim() || "Auto",
        },
      ]}
      totalSection={
        <div className="flex items-center justify-between text-sm font-semibold text-ink">
          <span>Opening Balance</span>
          <span>{formatIdr(parsedOpeningBalance)}</span>
        </div>
      }
      cancelHref="/finance/cash-bank"
      actions={
        <ErpButton
          type="submit"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={Building2} title="Ledger Integration">
          The account is linked to your Chart of Accounts and immediately
          available for disbursements, receipts, and bank statement
          reconciliations.
        </ErpFormAsideNotice>
      }
    />
  );
}
