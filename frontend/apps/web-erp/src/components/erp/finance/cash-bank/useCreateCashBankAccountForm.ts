"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import {
  buildCreateCashBankAccountPayload,
  INITIAL_CASH_BANK_ACCOUNT_FORM_VALUES,
  parseOpeningBalance,
  validateCashBankAccountForm,
  type CashBankAccountFormValues,
} from "@/components/erp/finance/cash-bank/cashBankAccountFormUtils";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createCashBankAccount } from "@/lib/workspace/workspaceClient";

/**
 * Form state, validation, and submission lifecycle for creating a Cash/Bank account.
 */
export function useCreateCashBankAccountForm() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<CashBankAccountFormValues>(
    INITIAL_CASH_BANK_ACCOUNT_FORM_VALUES,
  );

  const updateValues = useCallback(
    (patch: Partial<CashBankAccountFormValues>) => {
      setValues((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const parsedOpeningBalance = parseOpeningBalance(values.openingBalance);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateCashBankAccountForm(values, {
      isAllBranchesScope: branchScope.isAllBranchesScope,
      hasActiveBranches: branchScope.activeBranches.length > 0,
      effectiveBranchId: branchScope.effectiveBranchId,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const trimmedName = values.name.trim();

    await executeMutation(
      () =>
        createCashBankAccount(
          buildCreateCashBankAccountPayload(values, branchScope.effectiveBranchId),
        ),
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

  return {
    branchScope,
    feedback,
    submitting,
    values,
    parsedOpeningBalance,
    updateValues,
    handleSubmit,
  };
}
