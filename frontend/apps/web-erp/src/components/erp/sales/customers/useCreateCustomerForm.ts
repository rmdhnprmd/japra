"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import {
  buildCreateCustomerPayload,
  INITIAL_CUSTOMER_FORM_VALUES,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { createCustomer } from "@/lib/workspace/workspaceClient";

export function useCreateCustomerForm() {
  const router = useRouter();
  const { effectiveBranchId } = useModuleBranchScope("sales");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<CustomerFormValues>(
    INITIAL_CUSTOMER_FORM_VALUES,
  );

  const updateValues = useCallback((patch: Partial<CustomerFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!values.code.trim() || !values.name.trim()) {
      feedback.setErrorMessage("Customer code and company name are required.");
      return;
    }

    await executeMutation(
      () =>
        createCustomer(buildCreateCustomerPayload(values, effectiveBranchId)),
      {
        errorFallback: "Failed to register customer.",
        onSuccess: (res) => {
          const createdCode =
            res.data?.data.code ?? values.code.trim().toUpperCase();
          router.push(
            `/sales/customers?created=${encodeURIComponent(createdCode)}`,
          );
        },
      },
    );
  }

  return {
    feedback,
    submitting,
    values,
    updateValues,
    handleSubmit,
  };
}
