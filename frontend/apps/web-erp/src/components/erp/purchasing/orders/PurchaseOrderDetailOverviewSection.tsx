"use client";

import type { PurchaseOrderDetailDto } from "@japra/api-contract";
import { CalendarClock, CreditCard, FileSpreadsheet, FileText } from "lucide-react";
import Link from "next/link";
import {
  PurchasingDetailBranchField,
  PurchasingDetailSupplierIdentityHeader,
  PurchasingDetailSupplierPicField,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";

export function PurchaseOrderDetailOverviewSection({
  order,
}: {
  order: PurchaseOrderDetailDto;
}) {
  const hasTerms = Boolean(order.supplier_payment_terms_days);
  const hasNpwp = Boolean(order.supplier_npwp?.trim());

  return (
    <section aria-label="Supplier and purchase order overview" className="py-7 first:pt-0">
      <PurchasingDetailSupplierIdentityHeader
        supplierId={order.supplier_id}
        supplierName={order.supplier_name}
        supplierCode={order.supplier_code}
        supplierAvatarDataUrl={order.supplier_avatar_data_url}
        documentNumber={order.po_number}
        documentNumberLabel="purchase order number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <PurchasingDetailSupplierPicField
          picName={order.supplier_pic_name}
          email={order.supplier_email}
          phone={order.supplier_phone}
        />

        <ErpDetailField
          icon={CalendarClock}
          label="Expected Delivery"
          mono={Boolean(order.expected_delivery_date)}
          muted={!order.expected_delivery_date}
        >
          {order.expected_delivery_date ?? "Not specified"}
        </ErpDetailField>

        <PurchasingDetailBranchField
          branchName={order.branch_name}
          branchCode={order.branch_code}
        />

        <ErpDetailField
          icon={CreditCard}
          label="Payment Terms"
          muted={!hasTerms && !hasNpwp}
        >
          <div className="min-w-0">
            <span className={hasTerms ? "font-mono text-[13px] font-medium tabular-nums text-ink" : undefined}>
              {hasTerms ? `NET ${order.supplier_payment_terms_days} DAYS` : "Standard terms"}
            </span>
            {hasNpwp ? (
              <p className="mt-0.5 font-mono text-xs font-normal tabular-nums text-muted">
                NPWP: {order.supplier_npwp}
              </p>
            ) : null}
          </div>
        </ErpDetailField>

        {order.purchase_requisition_id && order.pr_number ? (
          <ErpDetailField icon={FileText} label="Source Requisition" mono>
            <Link
              href={`/purchasing/requisitions/${order.purchase_requisition_id}`}
              className="text-accent hover:underline"
            >
              {order.pr_number}
            </Link>
          </ErpDetailField>
        ) : null}

        {order.purchase_rfq_id && order.rfq_number ? (
          <ErpDetailField icon={FileSpreadsheet} label="Awarded From RFQ" mono>
            <Link
              href={`/purchasing/rfqs/${order.purchase_rfq_id}`}
              className="text-accent hover:underline"
            >
              {order.rfq_number}
            </Link>
          </ErpDetailField>
        ) : null}
      </ErpDetailFieldGrid>
    </section>
  );
}
