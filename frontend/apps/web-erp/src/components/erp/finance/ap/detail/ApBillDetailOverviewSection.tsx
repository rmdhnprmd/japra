"use client";

import type { ApBillDetailDto } from "@japra/api-contract";
import {
  ArrowUpRight,
  Calendar,
  CreditCard,
  FileCheck2,
  FileText,
  Landmark,
  Receipt,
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
import { formatDateId } from "@/lib/workspace/formatters";

export function ApBillDetailOverviewSection({
  bill,
}: {
  bill: ApBillDetailDto;
}) {
  const isOverdue = bill.status === "OVERDUE";
  const vendorInvoiceNo = bill.vendor_invoice_no?.trim() || null;
  const taxInvoiceNo = bill.tax_invoice_no?.trim() || null;
  const paymentRef = bill.last_payment_reference?.trim() || null;
  const bankAccountNo = bill.supplier_bank_account_number?.trim() || null;
  const bankCode = bill.supplier_bank_code?.trim() || null;
  const bankHolder = bill.supplier_bank_account_holder?.trim() || null;

  return (
    <section aria-label="Supplier and AP bill overview" className="py-7 first:pt-0">
      <PurchasingDetailSupplierIdentityHeader
        supplierId={bill.supplier_id}
        supplierName={bill.supplier_name}
        documentNumber={bill.bill_number}
        documentNumberLabel="AP bill number"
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

        <ErpDetailField icon={Calendar} label="Due Date" muted={!bill.due_date}>
          {bill.due_date ? (
            <div className="min-w-0">
              <span className="inline-flex flex-wrap items-center gap-2 font-mono text-[13px] font-medium tabular-nums">
                <span className={cn(isOverdue && "text-warning")}>
                  {formatDateId(bill.due_date)}
                </span>
                {isOverdue ? (
                  <ErpStatusBadge tone="warning" shape="pill">
                    Overdue
                  </ErpStatusBadge>
                ) : null}
              </span>
              {bill.created_by_name ? (
                <p className="mt-0.5 text-xs font-normal text-muted">
                  Created by {bill.created_by_name}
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

        <ErpDetailField
          icon={Landmark}
          label="Beneficiary Bank Account"
          muted={!bankAccountNo}
        >
          {bankAccountNo ? (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[13px] font-medium tabular-nums text-ink">
                {bankCode ? <span className="text-muted">{bankCode} ·</span> : null}
                <ErpCopyableText
                  value={bankAccountNo}
                  ariaLabel="Copy beneficiary bank account number"
                />
              </div>
              {bankHolder ? (
                <p className="mt-0.5 truncate text-xs font-normal text-muted" title={bankHolder}>
                  {bankHolder}
                </p>
              ) : null}
            </div>
          ) : (
            <span className="font-normal text-warning-ink">
              No bank account registered
            </span>
          )}
        </ErpDetailField>

        {paymentRef ? (
          <ErpDetailField
            icon={CreditCard}
            label="Last Payment Reference"
            mono
            fullWidth
          >
            <ErpCopyableText
              value={paymentRef}
              ariaLabel="Copy last payment reference"
            />
          </ErpDetailField>
        ) : null}
      </ErpDetailFieldGrid>
    </section>
  );
}
