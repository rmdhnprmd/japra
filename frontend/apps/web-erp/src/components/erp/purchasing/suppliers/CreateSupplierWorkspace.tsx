"use client";

import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { SupplierCreateDossierRail } from "@/components/erp/purchasing/suppliers/SupplierCreateDossierRail";
import { SupplierCreateSheetForm } from "@/components/erp/purchasing/suppliers/SupplierCreateSheetForm";
import { useCreateSupplierForm } from "@/components/erp/purchasing/suppliers/useCreateSupplierForm";
import { ErpSplitCreateShell } from "@/components/erp/shared/documents/ErpSplitCreateShell";

export function CreateSupplierWorkspace() {
  const form = useCreateSupplierForm();

  return (
    <ErpSplitCreateShell
      title="Add Supplier"
      description="Register a new vendor with contact details, NPWP, payment terms, and disbursement bank account."
      backHref="/purchasing/suppliers"
      backLabel="Back to Suppliers"
      subNav={<PurchasingSubNav />}
      feedback={form.feedback}
      onSubmit={form.handleSubmit}
      formCanvas={
        <SupplierCreateSheetForm
          values={form.values}
          codeCheck={form.codeCheck}
          disabled={form.submitting}
          onChange={form.updateValues}
        />
      }
      dossierRail={
        <SupplierCreateDossierRail
          values={form.values}
          submitting={form.submitting}
          codeTaken={form.codeCheck.isTaken}
        />
      }
    />
  );
}
