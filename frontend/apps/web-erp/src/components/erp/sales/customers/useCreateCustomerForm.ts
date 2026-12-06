"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import {
  buildCreateCustomerPayload,
  hasRequiredCustomerProfileFields,
  INITIAL_CUSTOMER_FORM_VALUES,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useUniqueCodeCheck } from "@/components/erp/shared/hooks/useUniqueCodeCheck";
import { createCustomer, fetchCustomers } from "@/lib/workspace/workspaceClient";

export function useCreateCustomerForm() {
  const router = useRouter();
  const { effectiveBranchId } = useModuleBranchScope("sales");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<CustomerFormValues>(
    INITIAL_CUSTOMER_FORM_VALUES,
  );

  const checkCustomerCodeExists = useCallback(async (normalizedCode: string) => {
    const res = await fetchCustomers({
      q: normalizedCode,
      sort: "code",
      dir: "asc",
      per_page: 50,
    });
    if (!res.ok || !res.data?.data) {
      throw new Error("Unable to verify customer code.");
    }
    return res.data.data.some(
      (customer) => customer.code.trim().toUpperCase() === normalizedCode,
    );
  }, []);

  const codeCheck = useUniqueCodeCheck({
    code: values.code,
    checkExists: checkCustomerCodeExists,
    enabled: !submitting,
  });

  const updateValues = useCallback((patch: Partial<CustomerFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const normalizedCode = values.code.trim().toUpperCase();
    if (!normalizedCode || !hasRequiredCustomerProfileFields(values)) {
      feedback.setErrorMessage(
        "Customer code, company name, PIC name, billing email, and phone are required.",
      );
      return;
    }

    if (codeCheck.isTaken) {
      feedback.setErrorMessage(
        `Customer code [${normalizedCode}] already exists in this workspace. Please use a different code.`,
      );
      return;
    }

    await executeMutation(
      () =>
        createCustomer(buildCreateCustomerPayload(values, effectiveBranchId)),
      {
        errorFallback: "Failed to register customer.",
        onError: (res) => {
          const errorCode =
            res.data && typeof res.data === "object" && "error" in res.data
              ? (res.data as { error?: unknown }).error
              : undefined;
          if (errorCode === "CUSTOMER_CODE_ALREADY_EXISTS") {
            codeCheck.markTaken(normalizedCode);
          }
        },
        onSuccess: (res) => {
          const createdCode = res.data?.data.code ?? normalizedCode;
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
    codeCheck,
    updateValues,
    handleSubmit,
  };
}
