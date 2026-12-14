"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { SalesOrderSortKey } from "./useSalesOrdersWorkspace";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesDocumentPartyFields,
  buildSalesTableSortConfig,
  computeSalesCardAmounts,
  formatSalesBreakdownLabel,
  summarizeSalesLines,
} from "../shared/salesDocumentUtils";
import { buildSalesOrderRowActions } from "./buildSalesOrderRowActions";
import { resolveSalesOrderBadgeTone } from "./salesOrderUtils";
import { formatSalesCustomerCardTitle } from "../shared/SalesCustomerPartyMeta";

interface SalesOrdersListProps {
  orders: SalesOrderDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  canDispatch: boolean;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  submitting: boolean;
  downloadingId: string | null;
  overridePendingSoId: string | null;
  onEditOrder: (order: SalesOrderDto) => void;
  onCancelOrder: (order: SalesOrderDto) => void;
  onPrintOrder: (order: SalesOrderDto) => void;
  onDownloadPdf: (order: SalesOrderDto) => void;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
  onDispatchDo: (order: SalesOrderDto) => void;
  onCreateInvoice: (order: SalesOrderDto) => void;
  onRecordDeposit: (order: SalesOrderDto) => void;
  sort?: Omit<ErpDocumentTableSortConfig<SalesOrderSortKey>, "columns">;
}

export function SalesOrdersList({
  orders,
  isFiltered = false,
  canMutate,
  canDispatch,
  canCreateInvoice,
  canVerifyAr,
  submitting,
  downloadingId,
  overridePendingSoId,
  onEditOrder,
  onCancelOrder,
  onPrintOrder,
  onDownloadPdf,
  onSubmitOrder,
  onDispatchDo,
  onCreateInvoice,
  onRecordDeposit,
  sort,
}: SalesOrdersListProps) {
  const rows: ErpDocumentTableListRow[] = orders.map((so) => {
    const grossSubtotal = so.lines.reduce(
      (sum, line) => sum + line.ordered_qty * line.unit_price,
      0,
    );
    const { taxAmount } = computeSalesCardAmounts(
      so.total_amount,
      grossSubtotal,
      so.discount_amount,
    );
    const { itemLabel, totalQty: totalOrderedQty } = summarizeSalesLines(
      so.lines,
      (l) => l.ordered_qty,
    );
    const totalDeliveredQty = so.lines.reduce((sum, l) => sum + l.delivered_qty, 0);

    return {
      id: so.id,
      detailHref: `/sales/orders/${so.id}`,
      documentNumber: so.so_number,
      documentSubtext: so.branch_name,
      ...buildSalesDocumentPartyFields(so, { secondaryLabel: so.payment_terms_type }),
      middleCell: (
        <div className="font-mono">
          <p className="text-ink">
            {itemLabel} · Qty {totalOrderedQty}
          </p>
          {totalDeliveredQty > 0 ? (
            <p className="mt-0.5 text-[10.5px] text-muted">
              Delivered {totalDeliveredQty}/{totalOrderedQty}
            </p>
          ) : null}
        </div>
      ),
      totalAmount: formatIdr(so.total_amount),
      statusLabel: formatEnumLabel(so.status),
      statusTone: resolveSalesOrderBadgeTone(so.status),
      actions: buildSalesOrderRowActions({
        order: so,
        canMutate,
        canDispatch,
        canCreateInvoice,
        canVerifyAr,
        submitting,
        isDownloading: downloadingId === so.id,
        overridePendingSoId,
        onEditOrder,
        onCancelOrder,
        onPrintOrder,
        onDownloadPdf,
        onSubmitOrder,
        onDispatchDo,
        onCreateInvoice,
        onRecordDeposit,
      }),
      actionsAriaLabel: `Actions for SO ${so.so_number}`,
      actionsTitle: "Sales order actions",
      cardActionsAriaLabel: `Quick actions for SO ${so.so_number}`,
      cardSubtitle: formatSalesCustomerCardTitle({
        customerName: so.customer_name,
        customerLocationName: so.customer_location_name,
        customerPicName: so.customer_pic_name,
        branchName: so.branch_name,
        extraParts: [
          so.payment_terms_type,
          so.has_special_discount ? "Special Discount" : null,
        ],
      }),
      cardMeta: so.approved_by_name
        ? `Approved by ${so.approved_by_name}`
        : so.confirmed_at && so.payment_terms_type === "CASH" && !so.has_special_discount
          ? "Auto-Confirmed (Cash Policy)"
          : undefined,
      cardBreakdown: formatSalesBreakdownLabel(grossSubtotal, taxAmount, so.discount_amount),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · Qty {totalOrderedQty}
          {totalDeliveredQty > 0 ? ` · Delivered ${totalDeliveredQty}/${totalOrderedQty}` : ""}
        </span>
      ),
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={buildSalesTableSortConfig(sort)}
      emptyMessage={
        isFiltered ? "No Sales Orders match the current filter." : "No Sales Orders found."
      }
      documentHeader="Order"
      partyHeader="Customer"
      middleHeader="Items / Delivery"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
