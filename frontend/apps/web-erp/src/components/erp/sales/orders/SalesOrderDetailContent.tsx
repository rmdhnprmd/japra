"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { ArrowUpRight, CreditCard, FileText } from "lucide-react";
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
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

export { SalesOrderDetailLinesSection } from "./SalesOrderDetailLinesSection";
export { SalesOrderDetailSidebar } from "./SalesOrderDetailSidebar";

export function SalesOrderDetailOverviewSection({
  order,
}: {
  order: SalesOrderDetailDto;
}) {
  const paymentTermsLabel =
    order.payment_terms_type === "CREDIT" && order.customer_payment_terms_days
      ? `CREDIT · NET ${order.customer_payment_terms_days}`
      : order.payment_terms_type;

  return (
    <section aria-label="Customer and sales order overview" className="py-7 first:pt-0">
      <SalesDetailCustomerIdentityHeader
        customerId={order.customer_id}
        customerName={order.customer_name}
        customerCode={order.customer_code}
        customerAvatarDataUrl={order.customer_avatar_data_url}
        customerLocationName={order.customer_location_name}
        documentNumber={order.so_number}
        documentNumberLabel="sales order number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={order.customer_pic_name}
          email={order.customer_email}
          phone={order.customer_phone}
        />

        <ErpDetailField icon={CreditCard} label="Payment Terms">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] font-medium tabular-nums text-ink">
                {paymentTermsLabel}
              </span>
              {order.has_special_discount ? (
                <ErpStatusBadge tone="warning" shape="pill">
                  Special Discount
                </ErpStatusBadge>
              ) : null}
            </div>
            <p className="mt-0.5 font-mono text-xs font-normal tabular-nums text-muted">
              Credit Limit: {formatIdr(order.customer_credit_limit)}
            </p>
          </div>
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={order.branch_name}
          branchCode={order.branch_code}
        />

        <ErpDetailField
          icon={FileText}
          label="Source Quotation"
          muted={!order.sales_quotation_id}
        >
          {order.sales_quotation_id ? (
            <Link
              href={`/sales/quotations/${order.sales_quotation_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{order.quotation_number ?? "View Quotation"}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Direct Sales Order"
          )}
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
