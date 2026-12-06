"use client";

import { Building2, Wallet } from "lucide-react";
import { CustomerCreditTermsFields } from "@/components/erp/sales/customers/CustomerCreditTermsFields";
import { CustomerProfileFields } from "@/components/erp/sales/customers/CustomerProfileFields";
import type { CustomerFormValues } from "@/components/erp/sales/customers/customerFormUtils";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface CustomerCreateFormSectionsProps {
  values: CustomerFormValues;
  onChange: (patch: Partial<CustomerFormValues>) => void;
}

export function CustomerCreateFormSections({
  values,
  onChange,
}: CustomerCreateFormSectionsProps) {
  return (
    <div className="space-y-5">
      <ErpFormSectionCard
        icon={Building2}
        title="Customer Identity & Contact"
        description="B2B customer master profile, PIC, location, billing contact details, NPWP, and address."
      >
        <CustomerProfileFields
          mode="create"
          idPrefix="customer"
          values={values}
          onChange={onChange}
        />
      </ErpFormSectionCard>

      <ErpFormSectionCard
        icon={Wallet}
        title="Commercial Terms & Credit Exposure"
        description="Default invoice payment terms (NET days) and initial B2B AR credit limit."
      >
        <CustomerCreditTermsFields
          idPrefix="customer"
          values={values}
          onChange={onChange}
        />
      </ErpFormSectionCard>
    </div>
  );
}
