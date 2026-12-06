"use client";

import { CustomerCreateDossierRail } from "@/components/erp/sales/customers/CustomerCreateDossierRail";
import { CustomerCreateSheetForm } from "@/components/erp/sales/customers/CustomerCreateSheetForm";
import { useCreateCustomerForm } from "@/components/erp/sales/customers/useCreateCustomerForm";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpSplitCreateShell } from "@/components/erp/shared/documents/ErpSplitCreateShell";

export function CreateCustomerWorkspace() {
  const form = useCreateCustomerForm();

  return (
    <ErpSplitCreateShell
      title="Add Customer"
      description="Register a B2B customer with billing contact details, NPWP, payment terms, and initial credit limit."
      backHref="/sales/customers"
      backLabel="Back to Customers"
      subNav={<SalesSubNav />}
      feedback={form.feedback}
      onSubmit={form.handleSubmit}
      formCanvas={
        <CustomerCreateSheetForm
          values={form.values}
          codeCheck={form.codeCheck}
          disabled={form.submitting}
          onChange={form.updateValues}
        />
      }
      dossierRail={
        <CustomerCreateDossierRail
          values={form.values}
          submitting={form.submitting}
          codeTaken={form.codeCheck.isTaken}
        />
      }
    />
  );
}
