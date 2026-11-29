"use client";

import { FileCheck2, ShieldCheck, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/ErpDocumentCreateShell";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { useModuleBranchScope } from "@/components/erp/shared/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { createSupplier } from "@/lib/workspace/workspaceClient";
import { PurchasingSubNav } from "./PurchasingSubNav";
import {
  SupplierCreateFormSections,
  type CreateSupplierFormValues,
} from "./SupplierCreateFormSections";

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
    <ErpDocumentCreateShell
      title="Add Supplier"
      description="Register a new vendor with contact details, NPWP, payment terms, and disbursement bank account."
      backHref="/purchasing/suppliers"
      backLabel="Back to Suppliers"
      subNav={<PurchasingSubNav />}
      feedback={feedback}
      onSubmit={handleSubmit}
      detailsSection={
        <SupplierCreateFormSections
          values={values}
          onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
        />
      }
      sidebar={
        <ErpDocumentSummarySidebar
          icon={FileCheck2}
          title="Supplier Summary"
          rows={[
            {
              label: "Code",
              mono: true,
              bold: true,
              value: values.code.trim() ? values.code.trim().toUpperCase() : "—",
            },
            {
              label: "Name",
              value: values.name.trim() || "Not entered",
            },
            {
              label: "Payment Terms",
              mono: true,
              bold: false,
              value: `NET ${Number(values.terms) || 0} days`,
            },
            {
              label: "NPWP",
              mono: true,
              bold: false,
              value: values.npwp.trim() || "—",
            },
            {
              label: "Bank Account",
              mono: true,
              bold: false,
              value: values.bankAccount.trim()
                ? `${
                    values.bankCode.trim() ? `${values.bankCode.trim().toUpperCase()} ` : ""
                  }${values.bankAccount.trim()}`
                : "Not set",
            },
          ]}
          cancelHref="/purchasing/suppliers"
          actions={
            <ErpButton type="submit" size="lg" rounded="xl" fullWidth disabled={submitting}>
              <UserPlus className="size-3.5" aria-hidden />
              <span>{submitting ? "Saving Supplier..." : "Create Supplier"}</span>
            </ErpButton>
          }
          asideNotice={
            <ErpFormAsideNotice icon={ShieldCheck} title="SoD Anti-Fraud Bank Governance">
              Initial bank details activate immediately upon registration. Any later edits to bank
              accounts automatically route through the Approval Inbox first.
            </ErpFormAsideNotice>
          }
        />
      }
    />
  );
}
