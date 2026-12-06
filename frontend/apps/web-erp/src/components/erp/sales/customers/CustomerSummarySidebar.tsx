"use client";

import { FileCheck2, ShieldCheck, UserPlus } from "lucide-react";
import {
  parseCreditLimit,
  parsePaymentTermsDays,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface CustomerSummarySidebarProps {
  values: CustomerFormValues;
  submitting: boolean;
}

export function CustomerSummarySidebar({
  values,
  submitting,
}: CustomerSummarySidebarProps) {
  const trimmedCode = values.code.trim();
  const termsDays = parsePaymentTermsDays(values.termsDays);
  const creditLimit = parseCreditLimit(values.creditLimit);

  return (
    <ErpDocumentSummarySidebar
      icon={FileCheck2}
      title="Customer Summary"
      rows={[
        {
          label: "Code",
          mono: true,
          bold: true,
          value: trimmedCode ? trimmedCode.toUpperCase() : "—",
        },
        {
          label: "Name",
          value: values.name.trim() || "Not entered",
        },
        {
          label: "PIC",
          value: values.picName.trim() || "—",
        },
        {
          label: "Location",
          value: values.locationName.trim() || "—",
        },
        {
          label: "Payment Terms",
          mono: true,
          value: termsDays === 0 ? "COD / NET 0 days" : `NET ${termsDays} days`,
        },
        {
          label: "Initial Credit Limit",
          mono: true,
          bold: true,
          value: formatIdr(creditLimit),
        },
        {
          label: "NPWP",
          mono: true,
          value: values.npwp.trim() || "—",
        },
      ]}
      cancelHref="/sales/customers"
      actions={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <UserPlus className="size-3.5" aria-hidden />
          <span>{submitting ? "Saving Customer..." : "Create Customer"}</span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={ShieldCheck} title="Credit Limit Governance">
          The initial credit limit takes effect immediately when the customer is registered. Future
          credit limit adjustments route through the Approval Inbox.
        </ErpFormAsideNotice>
      }
    />
  );
}
