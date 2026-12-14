"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import {
  buildCreateTaxAmendmentPayload,
  computeTaxAmendmentReadiness,
  createInitialTaxAmendmentFormValues,
  parseNonNegativeAmount,
  TAX_AMENDMENT_TYPE_META,
  validateTaxAmendmentForm,
  type TaxAmendmentFormValues,
} from "@/components/erp/finance/periods-claims/taxAmendmentFormUtils";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createTaxAmendment } from "@/lib/workspace/workspaceClient";

/**
 * Form state, validation, statutory rate helper, and submission lifecycle for creating an SPT Pembetulan draft.
 */
export function useCreateTaxAmendmentForm() {
  const router = useRouter();
  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<TaxAmendmentFormValues>(
    createInitialTaxAmendmentFormValues,
  );

  const updateValues = useCallback(
    (patch: Partial<TaxAmendmentFormValues>) => {
      setValues((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const resolvedBranchId =
    branchScope.effectiveBranchId || branchScope.branchParam || "";
  const parsedDpp = parseNonNegativeAmount(values.dppAmount);
  const parsedTax = parseNonNegativeAmount(values.taxAmount);
  const readiness = computeTaxAmendmentReadiness(
    values,
    Boolean(resolvedBranchId),
  );

  const handleApplyStatutoryRate = useCallback(() => {
    const rate = TAX_AMENDMENT_TYPE_META[values.taxType].defaultRate;
    if (rate === null || parsedDpp === null || parsedDpp < 0) return;
    updateValues({ taxAmount: String(Math.round(parsedDpp * rate)) });
  }, [parsedDpp, updateValues, values.taxType]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateTaxAmendmentForm(values, resolvedBranchId);
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const trimmedOrig = values.originalPeriod.trim();

    await executeMutation(
      () =>
        createTaxAmendment(
          buildCreateTaxAmendmentPayload(values, resolvedBranchId),
        ),
      {
        errorFallback: "Failed to create Tax Amendment draft.",
        onSuccess: (res) => {
          const createdType = res.data?.data.tax_type ?? values.taxType;
          const createdPeriod =
            res.data?.data.original_period_ym ?? trimmedOrig;
          router.push(
            `/finance/periods?tab=SPT&created_spt=${encodeURIComponent(
              `${createdType} (${createdPeriod})`,
            )}`,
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
    parsedDpp,
    parsedTax,
    readiness,
    updateValues,
    handleApplyStatutoryRate,
    handleSubmit,
  };
}
