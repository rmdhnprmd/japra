"use client";

import type { SalesQuotationDetailDto } from "@japra/api-contract";
import { AlertCircle, ArrowUpRight, CalendarClock, FileCheck2 } from "lucide-react";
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
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

export { QuotationDetailLinesSection } from "./QuotationDetailLinesSection";
export { QuotationDetailSidebar } from "./QuotationDetailSidebar";
export { resolveQuotationStatusTone } from "./quotationDetailUtils";

export function QuotationDetailOverviewSection({
  quotation,
}: {
  quotation: SalesQuotationDetailDto;
}) {
  return (
    <section aria-label="Customer and quotation overview" className="py-7 first:pt-0">
      <SalesDetailCustomerIdentityHeader
        customerId={quotation.customer_id}
        customerName={quotation.customer_name}
        customerCode={quotation.customer_code}
        customerAvatarDataUrl={quotation.customer_avatar_data_url}
        customerLocationName={quotation.customer_location_name}
        documentNumber={quotation.quotation_number}
        documentNumberLabel="quotation number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={quotation.customer_pic_name}
          email={quotation.customer_email}
          phone={quotation.customer_phone}
        />

        <ErpDetailField
          icon={CalendarClock}
          label="Valid Until"
          mono={Boolean(quotation.valid_until)}
          muted={!quotation.valid_until}
        >
          {quotation.valid_until ?? "No expiry date"}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={quotation.branch_name}
          branchCode={quotation.branch_code}
        />

        <ErpDetailField
          icon={FileCheck2}
          label="Converted Order"
          muted={!quotation.converted_sales_order_id}
        >
          {quotation.converted_sales_order_id ? (
            <Link
              href={`/sales/orders/${quotation.converted_sales_order_id}`}
              className="inline-flex items-center gap-1 font-medium text-accent transition hover:underline"
            >
              <span>View Sales Order</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Not converted yet"
          )}
        </ErpDetailField>
      </ErpDetailFieldGrid>

      {quotation.rejection_reason ? (
        <div className="mt-6 border-t border-line pt-5">
          <ErpGovernanceNote
            icon={AlertCircle}
            tone="danger"
            title="Rejection Reason"
          >
            <p className="whitespace-pre-wrap text-ink">{quotation.rejection_reason}</p>
          </ErpGovernanceNote>
        </div>
      ) : null}
    </section>
  );
}
