"use client";

import type { GrnDetailDto } from "@japra/api-contract";
import { CalendarClock, FileText, RotateCcw, Truck } from "lucide-react";
import Link from "next/link";
import {
  PurchasingDetailBranchField,
  PurchasingDetailSupplierIdentityHeader,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatDateTimeId } from "@/lib/workspace/formatters";

export function GrnDetailOverviewSection({ grn }: { grn: GrnDetailDto }) {
  const isReversed = grn.status === "REVERSED";
  const deliveryNo = grn.vendor_delivery_no?.trim() || null;
  const receiverName = grn.received_by_name?.trim() || "Warehouse";

  return (
    <section
      aria-label="Supplier and goods receipt overview"
      className="py-7 first:pt-0"
    >
      <PurchasingDetailSupplierIdentityHeader
        supplierId={grn.supplier_id}
        supplierName={grn.supplier_name}
        supplierCode={grn.supplier_code}
        supplierAvatarDataUrl={grn.supplier_avatar_data_url}
        documentNumber={grn.grn_number}
        documentNumberLabel="GRN number"
      />

      {isReversed ? (
        <ErpCallout
          tone="danger"
          size="sm"
          icon={<RotateCcw className="size-4 shrink-0" aria-hidden />}
          className="mt-6"
        >
          <div>
            <p className="font-semibold">
              Reversed by {grn.reversed_by_name?.trim() || "Staff"} on{" "}
              {formatDateTimeId(grn.reversed_at ?? null)}
            </p>
            {grn.reversal_reason ? (
              <p className="mt-0.5 text-xs">Reason: {grn.reversal_reason}</p>
            ) : null}
          </div>
        </ErpCallout>
      ) : null}

      <ErpDetailFieldGrid className="mt-7">
        <ErpDetailField
          icon={FileText}
          label="Source Purchase Order"
          mono={Boolean(grn.purchase_order_id)}
          muted={!grn.purchase_order_id}
        >
          {grn.purchase_order_id ? (
            <Link
              href={`/purchasing/orders/${grn.purchase_order_id}`}
              className="text-accent transition hover:underline"
            >
              {grn.po_number ?? grn.purchase_order_id}
            </Link>
          ) : (
            "Not linked"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Truck}
          label="Vendor Delivery No."
          mono={Boolean(deliveryNo)}
          muted={!deliveryNo}
        >
          {deliveryNo ?? "Not recorded"}
        </ErpDetailField>

        <PurchasingDetailBranchField
          branchName={grn.branch_name}
          branchCode={grn.branch_code}
        />

        <ErpDetailField
          icon={CalendarClock}
          label="Received At"
          muted={!grn.received_at}
        >
          <div className="min-w-0">
            <span
              className={
                grn.received_at
                  ? "font-mono text-[13px] font-medium tabular-nums text-ink"
                  : undefined
              }
            >
              {grn.received_at ? formatDateTimeId(grn.received_at) : "Not recorded"}
            </span>
            <p className="mt-0.5 text-xs font-normal text-muted">
              Received by {receiverName}
            </p>
          </div>
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}
