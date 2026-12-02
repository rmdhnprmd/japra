"use client";

import { Building2, Landmark } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { SupplierBankFields } from "./SupplierBankFields";
import { SupplierProfileFields, type SupplierFormValues } from "./SupplierProfileFields";

export type CreateSupplierFormValues = SupplierFormValues;

interface SupplierCreateFormSectionsProps {
  values: CreateSupplierFormValues;
  onChange: (patch: Partial<CreateSupplierFormValues>) => void;
}

export function SupplierCreateFormSections({
  values,
  onChange,
}: SupplierCreateFormSectionsProps) {
  return (
    <div className="space-y-5">
      <ErpFormSectionCard
        icon={Building2}
        title="Vendor Profile & Payment Terms"
        description="Core vendor profile, PO contact details, NPWP, and default payment terms."
      >
        <SupplierProfileFields
          mode="create"
          idPrefix="supplier"
          values={values}
          onChange={onChange}
          gridClassName="mt-4 grid gap-4 sm:grid-cols-2"
        />
      </ErpFormSectionCard>

      <ErpFormSectionCard
        icon={Landmark}
        title="Disbursement Bank Account (Optional)"
        description="Destination account for AP disbursements. Bank changes on existing suppliers require Approval Inbox review."
      >
        <SupplierBankFields
          mode="create"
          idPrefix="supplier"
          values={values}
          onChange={onChange}
          gridClassName="mt-4 grid gap-4 sm:grid-cols-3"
        />
      </ErpFormSectionCard>
    </div>
  );
}
