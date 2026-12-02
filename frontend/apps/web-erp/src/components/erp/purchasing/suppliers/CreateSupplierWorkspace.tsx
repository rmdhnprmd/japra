"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { createSupplier } from "@/lib/workspace/workspaceClient";
import { PurchasingDocumentCreateShell } from "@/components/erp/purchasing/shared/PurchasingDocumentCreateShell";
import {
  SupplierCreateFormSections,
  type CreateSupplierFormValues,
} from "./SupplierCreateFormSections";
import { SupplierSummarySidebar } from "./SupplierSummarySidebar";

const INITIAL_VALUES: CreateSupplierFormValues = {
  code: "",
  name: "",
  email: "",
  phone: "",
  npwp: "",
  terms: "30",
  bankCode: "",
  bankAccount: "",
  bankHolder: "",
};

export function CreateSupplierWorkspace() {
  const router = useRouter();
  const { effectiveBranchId } = useModuleBranchScope("purchasing");
  const feedback = useErpFeedback();
  const { submitting, runMutation } = useErpMutation(feedback);
  const [values, setValues] = useState<CreateSupplierFormValues>(INITIAL_VALUES);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    if (!values.code.trim() || !values.name.trim()) {
      feedback.setErrorMessage("Supplier code and name are required.");
      return;
    }

    await runMutation(
      () =>
        createSupplier({
          branch_id: effectiveBranchId || undefined,
          code: values.code.trim(),
          name: values.name.trim(),
          contact_email: values.email.trim() || undefined,
          phone_number: values.phone.trim() || undefined,
          tax_id_npwp: values.npwp.trim() || undefined,
          payment_terms_days: Number(values.terms) || 0,
          bank_code: values.bankCode.trim() || undefined,
          bank_account_number: values.bankAccount.trim() || undefined,
          bank_account_holder: values.bankHolder.trim() || undefined,
        }),
      {
        errorFallback: "Failed to register new supplier.",
        onSuccess: (res) => {
          const created = res.data?.data;
          if (!created) return;
          router.push(`/purchasing/suppliers?created=${encodeURIComponent(created.code)}`);
        },
      },
    );
  }

  return (
    <PurchasingDocumentCreateShell
      title="Add Supplier"
      description="Register a new vendor with contact details, NPWP, payment terms, and disbursement bank account."
      backHref="/purchasing/suppliers"
      backLabel="Back to Suppliers"
      feedback={feedback}
      onSubmit={handleSubmit}
      detailsSection={
        <SupplierCreateFormSections
          values={values}
          onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
        />
      }
      sidebar={<SupplierSummarySidebar values={values} submitting={submitting} />}
    />
  );
}
