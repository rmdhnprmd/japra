"use client";

import { FileCheck2, ShieldCheck, UserPlus } from "lucide-react";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { CreateSupplierFormValues } from "./SupplierCreateFormSections";

interface SupplierSummarySidebarProps {
  values: CreateSupplierFormValues;
  submitting: boolean;
}

export function SupplierSummarySidebar({ values, submitting }: SupplierSummarySidebarProps) {
  const code = values.code.trim();
  const bankCode = values.bankCode.trim();
  const bankAccount = values.bankAccount.trim();

  return (
    <ErpDocumentSummarySidebar
      icon={FileCheck2}
      title="Supplier Summary"
      rows={[
        { label: "Code", mono: true, bold: true, value: code ? code.toUpperCase() : "—" },
        { label: "Name", value: values.name.trim() || "Not entered" },
        {
          label: "Payment Terms",
          mono: true,
          bold: false,
          value: `NET ${Number(values.terms) || 0} days`,
        },
        { label: "NPWP", mono: true, bold: false, value: values.npwp.trim() || "—" },
        {
          label: "Bank Account",
          mono: true,
          bold: false,
          value: bankAccount
            ? `${bankCode ? `${bankCode.toUpperCase()} ` : ""}${bankAccount}`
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
  );
}
