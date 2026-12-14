"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  buildCreateCoaAccountPayload,
  computeCoaAccountReadiness,
  INITIAL_COA_ACCOUNT_FORM_VALUES,
  resolveCoaTargetBranchId,
  validateCoaAccountForm,
  type CoaAccountFormValues,
} from "@/components/erp/finance/coa/coaAccountFormUtils";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createCoaAccount } from "@/lib/workspace/workspaceClient";

/**
 * Form state, validation, readiness tracking, and submission lifecycle
 * for creating a Chart of Accounts entry.
 */
export function useCreateCoaAccountForm() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<CoaAccountFormValues>(
    INITIAL_COA_ACCOUNT_FORM_VALUES,
  );

  const updateValues = useCallback(
    (patch: Partial<CoaAccountFormValues>) => {
      setValues((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const resolvedBranchId = resolveCoaTargetBranchId(
    values.branchScoped,
    branchScope.effectiveBranchId,
    branchScope.branchParam,
  );

  const readiness = useMemo(
    () => computeCoaAccountReadiness(values, resolvedBranchId),
    [values, resolvedBranchId],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateCoaAccountForm(values, resolvedBranchId);
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const trimmedCode = values.code.trim();

    await executeMutation(
      () =>
        createCoaAccount(
          buildCreateCoaAccountPayload(values, resolvedBranchId),
        ),
      {
        errorFallback: "Failed to create COA account.",
        onSuccess: (res) => {
          const createdCode = res.data?.data.code ?? trimmedCode;
          router.push(
            `${COA_ROUTES.list}?created_coa=${encodeURIComponent(createdCode)}`,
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
    readiness,
    updateValues,
    handleSubmit,
  };
}
