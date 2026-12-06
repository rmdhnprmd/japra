"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  CashBankAccountFormSection,
  type CashBankAccountType,
} from "@/components/erp/finance/cash-bank/CashBankAccountFormSection";
import { CashBankAccountSummarySidebar } from "@/components/erp/finance/cash-bank/CashBankAccountSummarySidebar";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createCashBankAccount } from "@/lib/workspace/workspaceClient";

export function CreateCashBankAccountWorkspace() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<CashBankAccountType>("BANK");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [coaCode, setCoaCode] = useState("");

  const parsedOpeningBalance = Number(openingBalance) || 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const trimmedName = name.trim();
    if (!trimmedName) {
      feedback.setErrorMessage("Account name is required.");
      return;
    }

    if (parsedOpeningBalance < 0) {
      feedback.setErrorMessage("Opening balance cannot be negative.");
      return;
    }

    await executeMutation(
      () =>
        createCashBankAccount({
          branch_id: branchScope.effectiveBranchId || undefined,
          name: trimmedName,
          account_type: accountType,
          bank_name: bankName.trim() || undefined,
          account_number: accountNumber.trim() || undefined,
          coa_code: coaCode.trim() || undefined,
          opening_balance: parsedOpeningBalance,
        }),
      {
        errorFallback: "Failed to create Cash/Bank account.",
        onSuccess: (res) => {
          const createdName = res.data?.data.name ?? trimmedName;
          router.push(
            `/finance/cash-bank?created_account=${encodeURIComponent(createdName)}`,
          );
        },
      },
    );
  }

  return (
    <ErpDocumentCreateShell
      title="Create Cash / Bank Account"
      description="Register a branch cash register, bank account, or payment clearing account linked to your Chart of Accounts."
      backHref="/finance/cash-bank"
      backLabel="Back to Cash & Bank"
      subNav={<FinanceSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      detailsSection={
        <CashBankAccountFormSection
          isAllBranchesScope={branchScope.isAllBranchesScope}
          effectiveBranchId={branchScope.effectiveBranchId}
          activeBranches={branchScope.activeBranches}
          name={name}
          accountType={accountType}
          bankName={bankName}
          accountNumber={accountNumber}
          openingBalance={openingBalance}
          coaCode={coaCode}
          onBranchChange={branchScope.setManualBranchId}
          onNameChange={setName}
          onAccountTypeChange={setAccountType}
          onBankNameChange={setBankName}
          onAccountNumberChange={setAccountNumber}
          onOpeningBalanceChange={setOpeningBalance}
          onCoaCodeChange={setCoaCode}
        />
      }
      sidebar={
        <CashBankAccountSummarySidebar
          branchName={branchScope.effectiveBranch?.name ?? "Default Branch"}
          name={name}
          accountType={accountType}
          bankName={bankName}
          accountNumber={accountNumber}
          coaCode={coaCode}
          parsedOpeningBalance={parsedOpeningBalance}
          submitting={submitting}
        />
      }
    />
  );
}
