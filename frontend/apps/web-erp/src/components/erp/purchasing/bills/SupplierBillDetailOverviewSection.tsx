"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  Calendar,
  FileCheck2,
  FileText,
  Landmark,
  Receipt,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import {
  PurchasingDetailBranchField,
  PurchasingDetailSupplierIdentityHeader,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyableText } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

export function SupplierBillDetailOverviewSection({
  bill,
}: {
  bill: SupplierBillDetailDto;
}) {
  const isOverdue = bill.status === "OVERDUE";
  const vendorInvoiceNo = bill.vendor_invoice_no?.trim() || null;
  const taxInvoiceNo = bill.tax_invoice_no?.trim() || null;
  const paymentRef = bill.last_payment_reference?.trim() || null;
  const supplierPic = bill.supplier_pic_name?.trim() || null;

  return (
    <section
      aria-label="Supplier and bill overview"
      className="py-7 first:pt-0"
    >
      <PurchasingDetailSupplierIdentityHeader
        supplierId={bill.supplier_id}
        supplierName={bill.supplier_name}
        supplierCode={bill.supplier_code}
        supplierAvatarDataUrl={bill.supplier_avatar_data_url}
        documentNumber={bill.bill_number}
        documentNumberLabel="supplier bill number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField
          icon={FileText}
          label="Source Purchase Order"
          muted={!bill.purchase_order_id}
        >
          {bill.purchase_order_id ? (
            <Link
              href={`/purchasing/orders/${bill.purchase_order_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{bill.po_number ?? bill.purchase_order_id}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Standalone Bill"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Calendar}
          label="Due Date"
          muted={!bill.due_date}
        >
          {bill.due_date ? (
            <div className="min-w-0">
              <span className="inline-flex flex-wrap items-center gap-2 font-mono text-[13px] font-medium tabular-nums">
                <span className={cn(isOverdue && "text-warning")}>
                  {bill.due_date}
                </span>
                {isOverdue ? (
                  <ErpStatusBadge tone="warning" shape="pill">
                    Overdue
                  </ErpStatusBadge>
                ) : null}
              </span>
              {bill.supplier_payment_terms_days ? (
                <p className="mt-0.5 text-xs font-normal text-muted">
                  NET {bill.supplier_payment_terms_days} days
                </p>
              ) : null}
            </div>
          ) : (
            "Not specified"
          )}
        </ErpDetailField>

        <PurchasingDetailBranchField
          label="Branch"
          branchName={bill.branch_name}
          branchCode={bill.branch_code}
        />

        <ErpDetailField
          icon={Receipt}
          label="Vendor Invoice No."
          mono={Boolean(vendorInvoiceNo)}
          muted={!vendorInvoiceNo}
        >
          {vendorInvoiceNo ? (
            <ErpCopyableText
              value={vendorInvoiceNo}
              ariaLabel="Copy vendor invoice number"
            />
          ) : (
            "Not recorded"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={FileCheck2}
          label="Tax Invoice (Faktur Pajak)"
          mono={Boolean(taxInvoiceNo)}
          muted={!taxInvoiceNo}
        >
          {taxInvoiceNo ? (
            <ErpCopyableText
              value={taxInvoiceNo}
              ariaLabel="Copy tax invoice number"
            />
          ) : (
            "Not recorded"
          )}
        </ErpDetailField>

        {paymentRef ? (
          <ErpDetailField icon={Landmark} label="Last Payment Reference" mono>
            <ErpCopyableText
              value={paymentRef}
              ariaLabel="Copy payment reference"
            />
          </ErpDetailField>
        ) : (
          <ErpDetailField
            icon={UserRound}
            label="Supplier PIC"
            muted={!supplierPic}
          >
            {supplierPic ?? "Not specified"}
          </ErpDetailField>
        )}
      </ErpDetailFieldGrid>

      {bill.capitalized_assets && bill.capitalized_assets.length > 0 ? (
        <div className="mt-5 rounded-xl border border-line bg-surface-2/50 p-3 text-xs">
          <p className="font-mono text-[10px] uppercase text-muted">
            Capitalized Fixed Assets ({bill.capitalized_assets.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {bill.capitalized_assets.map((fa) => (
              <Link
                key={fa.id}
                href="/assets"
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1 font-mono text-[11px] font-medium text-accent hover:underline"
              >
                <span>{fa.asset_code}</span>
                <span className="text-muted">({fa.asset_tag})</span>
                <span>· {fa.name}</span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
