"use client";

import type { SalesInvoiceDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  Calendar,
  FileCheck2,
  FileText,
  Landmark,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

export { SalesInvoiceDetailLinesSection } from "./SalesInvoiceDetailLinesSection";
export { SalesInvoiceDetailSidebar } from "./SalesInvoiceDetailSidebar";
export {
  SalesInvoiceCreditApplicationsSection,
  SalesInvoiceReceiptsSection,
} from "./SalesInvoiceSettlementSections";
export { SalesInvoiceVerifySection } from "./SalesInvoiceVerifySection";

export function SalesInvoiceDetailOverviewSection({
  invoice,
}: {
  invoice: SalesInvoiceDetailDto;
}) {
  const isOverdue = invoice.status === "OVERDUE";

  return (
    <section
      aria-label="Customer and invoice overview"
      className="py-7 first:pt-0"
    >
      <SalesDetailCustomerIdentityHeader
        customerId={invoice.customer_id}
        customerName={invoice.customer_name}
        customerCode={invoice.customer_code}
        customerAvatarDataUrl={invoice.customer_avatar_data_url}
        customerLocationName={invoice.customer_location_name}
        documentNumber={invoice.invoice_number}
        documentNumberLabel="invoice number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={invoice.customer_pic_name}
          email={invoice.customer_email}
          phone={invoice.customer_phone}
        />

        <ErpDetailField
          icon={FileText}
          label="Linked Sales Order"
          muted={!invoice.sales_order_id}
        >
          {invoice.sales_order_id ? (
            <Link
              href={`/sales/orders/${invoice.sales_order_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{invoice.so_number ?? invoice.sales_order_id}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Standalone Invoice"
          )}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={invoice.branch_name}
          branchCode={invoice.branch_code}
        />

        <ErpDetailField
          icon={Calendar}
          label="Due Date"
          mono
          muted={!invoice.due_date}
        >
          {invoice.due_date ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className={cn(isOverdue && "text-warning")}>
                {invoice.due_date}
              </span>
              {isOverdue ? (
                <ErpStatusBadge tone="warning" shape="pill">
                  Overdue
                </ErpStatusBadge>
              ) : null}
            </span>
          ) : (
            "Not specified"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Receipt}
          label="Tax Invoice (Faktur)"
          mono
          muted={!invoice.tax_invoice_no}
        >
          {invoice.tax_invoice_no ? (
            <span className="inline-flex items-center gap-1.5">
              <span>{invoice.tax_invoice_no}</span>
              <ErpCopyButton
                value={invoice.tax_invoice_no}
                ariaLabel="Copy tax invoice number"
                title={`Copy ${invoice.tax_invoice_no}`}
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          ) : (
            "Not assigned"
          )}
        </ErpDetailField>

        {invoice.ar_payment_reference ? (
          <ErpDetailField icon={Landmark} label="AR Payment Reference" mono>
            <span className="inline-flex items-center gap-1.5">
              <span>{invoice.ar_payment_reference}</span>
              <ErpCopyButton
                value={invoice.ar_payment_reference}
                ariaLabel="Copy AR payment reference"
                title={`Copy ${invoice.ar_payment_reference}`}
                className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
                iconClassName="size-3"
              />
            </span>
          </ErpDetailField>
        ) : (
          <ErpDetailField
            icon={FileCheck2}
            label="Customer NPWP"
            mono
            muted={!invoice.customer_npwp}
          >
            {invoice.customer_npwp || "Not registered"}
          </ErpDetailField>
        )}
      </ErpDetailFieldGrid>
    </section>
  );
}
