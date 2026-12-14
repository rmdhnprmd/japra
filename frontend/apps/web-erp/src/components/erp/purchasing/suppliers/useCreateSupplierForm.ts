"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import {
  buildCreateSupplierPayload,
  hasRequiredSupplierFields,
  INITIAL_SUPPLIER_FORM_VALUES,
  type SupplierFormValues,
} from "@/components/erp/purchasing/suppliers/supplierFormUtils";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useUniqueCodeCheck } from "@/components/erp/shared/hooks/useUniqueCodeCheck";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { createSupplier, fetchSuppliers } from "@/lib/workspace/workspaceClient";

export function useCreateSupplierForm() {
  const router = useRouter();
  const { effectiveBranchId } = useModuleBranchScope("purchasing");
  const feedback = useErpFeedback();
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [values, setValues] = useState<SupplierFormValues>(
    INITIAL_SUPPLIER_FORM_VALUES,
  );

  const checkSupplierCodeExists = useCallback(async (normalizedCode: string) => {
    const res = await fetchSuppliers(normalizedCode);
    if (!res.ok || !res.data?.data) {
      throw new Error("Unable to verify supplier code.");
    }
    return res.data.data.some(
      (supplier) => supplier.code.trim().toUpperCase() === normalizedCode,
    );
  }, []);

  const codeCheck = useUniqueCodeCheck({
    code: values.code,
    checkExists: checkSupplierCodeExists,
    enabled: !submitting,
  });

  const updateValues = useCallback((patch: Partial<SupplierFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const normalizedCode = values.code.trim().toUpperCase();
    if (!hasRequiredSupplierFields(values)) {
      feedback.setErrorMessage(
        "Supplier code, legal/trading name, PIC name, and vendor address are required.",
      );
      return;
    }

    if (codeCheck.isTaken) {
      feedback.setErrorMessage(
        `Supplier code [${normalizedCode}] already exists in this workspace. Please use a different code.`,
      );
      return;
    }

    await executeMutation(
      () =>
        createSupplier(buildCreateSupplierPayload(values, effectiveBranchId)),
      {
        errorFallback: "Failed to register new supplier.",
        onError: (res) => {
          const errorCode =
            res.data && typeof res.data === "object" && "error" in res.data
              ? (res.data as { error?: unknown }).error
              : undefined;
          if (errorCode === "DUPLICATE_SUPPLIER_CODE") {
            codeCheck.markTaken(normalizedCode);
          }
        },
        onSuccess: (res) => {
          const createdCode = res.data?.data.code ?? normalizedCode;
          router.push(
            `/purchasing/suppliers?created=${encodeURIComponent(createdCode)}`,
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
