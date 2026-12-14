"use client";

import type { PurchaseRfqDetailDto } from "@japra/api-contract";
import Link from "next/link";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import {
  resolveRfqStatusTone,
  resolveVendorQuoteStatusTone,
} from "./rfqUtils";

export function RfqDetailSidebar({
  rfq,
  canMutate,
  onRecordQuoteForSupplier,
}: {
  rfq: PurchaseRfqDetailDto;
  canMutate: boolean;
  onRecordQuoteForSupplier: (supplierId: string) => void;
}) {
  const lowestTotal = rfq.comparison.lowest_quoted_total ?? 0;

  const specRows: ErpDetailSpecRow[] = [
    { label: "RFQ No.", value: rfq.rfq_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveRfqStatusTone(rfq.status)}>
          {formatEnumLabel(rfq.status)}
        </ErpStatusBadge>
      ),
    },
    ...(rfq.purchase_requisition_id && rfq.pr_number
      ? [
          {
            label: "Origin PR",
            mono: true,
            value: (
              <Link
                href={`/purchasing/requisitions/${rfq.purchase_requisition_id}`}
                className="text-accent hover:underline"
              >
                {rfq.pr_number}
              </Link>
            ),
          } satisfies ErpDetailSpecRow,
        ]
      : []),
    ...(rfq.awarded_purchase_order_id && rfq.awarded_po_number
      ? [
          {
            label: "Awarded PO",
            mono: true,
            value: (
              <Link
                href={`/purchasing/orders/${rfq.awarded_purchase_order_id}`}
                className="text-accent hover:underline"
              >
                {rfq.awarded_po_number}
              </Link>
            ),
          } satisfies ErpDetailSpecRow,
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel={
            rfq.comparison.lowest_quoted_total !== null
              ? "Lowest Quoted Total"
              : "Target Items"
          }
          total={lowestTotal}
          summaryText={`${rfq.quoted_vendor_count} / ${rfq.invited_vendor_count} vendor quotes · ${rfq.lines.length} SKU(s)`}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title={`Invited Vendors (${rfq.vendors.length})`}>
        <div className="space-y-2 text-xs">
          {rfq.vendors.map((v) => (
            <div
              key={v.id}
              className="rounded-lg border border-line bg-bg/50 p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{v.supplier_name}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {v.quoted_total !== null ? formatIdr(v.quoted_total) : "No quote yet"}
                    {v.lead_time_days !== null ? ` · ${v.lead_time_days}d` : ""}
                  </p>
                </div>
                <ErpStatusBadge tone={resolveVendorQuoteStatusTone(v.quote_status)}>
                  {formatEnumLabel(v.quote_status)}
                </ErpStatusBadge>
              </div>
              {rfq.can_record_quote && canMutate ? (
                <div className="mt-2">
                  <ErpButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    rounded="lg"
                    onClick={() => onRecordQuoteForSupplier(v.supplier_id)}
                    className="h-7 px-2 text-[11px]"
                  >
                    {v.quote_status === "QUOTED" ? "Edit Quote" : "Record Quote"}
                  </ErpButton>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
