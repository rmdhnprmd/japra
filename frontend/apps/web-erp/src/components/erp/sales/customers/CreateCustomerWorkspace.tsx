"use client";

import { CustomerCreateFormSections } from "@/components/erp/sales/customers/CustomerCreateFormSections";
import { CustomerSummarySidebar } from "@/components/erp/sales/customers/CustomerSummarySidebar";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { useCreateCustomerForm } from "@/components/erp/sales/customers/useCreateCustomerForm";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";

export function CreateCustomerWorkspace() {
  const form = useCreateCustomerForm();

  return (
    <ErpDocumentCreateShell
      title="Add Customer"
      description="Register a B2B customer with billing contact details, NPWP, payment terms, and initial credit limit."
      backHref="/sales/customers"
      backLabel="Back to Customers"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      onSubmit={form.handleSubmit}
      detailsSection={
        <CustomerCreateFormSections
          values={form.values}
          onChange={form.updateValues}
        />
      }
      sidebar={
        <CustomerSummarySidebar
          values={form.values}
          submitting={form.submitting}
        />
      }
    />
  );
}
