"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import type { ReactNode } from "react";
import {
  computeDocumentCardAmounts,
  formatDocumentBreakdownLabel,
} from "@/components/erp/shared/documents/documentAmountUtils";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { buildPurchaseOrderRowActions } from "./buildPurchaseOrderRowActions";
import {
  resolvePurchaseOrderBadgeTone,
  type PurchaseOrderSortKey,
} from "./purchaseOrdersWorkspaceUtils";

interface PurchaseOrdersListProps {
  orders: PurchaseOrderDto[];
  isFiltered?: boolean;
  canSubmit: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onClosePo: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onDownloadPdfPo: (order: PurchaseOrderDto) => void;
  onDuplicatePo: (order: PurchaseOrderDto) => void;
  onCreateBillPo: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
  sort?: Omit<ErpDocumentTableSortConfig<PurchaseOrderSortKey>, "columns">;
}

export function PurchaseOrdersList({
  orders,
  isFiltered = false,
  canSubmit,
  submitting,
  downloadingPdf = false,
  onEditPo,
  onCancelPo,
  onClosePo,
  onPrintPo,
  onDownloadPdfPo,
  onDuplicatePo,
  onCreateBillPo,
  onWhatsappPo,
  onEmailPo,
  onSubmitPo,
  sort,
}: PurchaseOrdersListProps) {
  const rows: ErpDocumentTableListRow[] = orders.map((po) => {
    const subtotal = po.lines.reduce(
      (sum, line) => sum + line.ordered_qty * line.unit_price,
      0,
    );
    const { taxAmount } = computeDocumentCardAmounts(po.total_amount, subtotal);
    const totalOrderedQty = po.lines.reduce((sum, line) => sum + line.ordered_qty, 0);
    const totalReceivedQty = po.lines.reduce((sum, line) => sum + line.received_qty, 0);
    const itemLabel = po.lines.length === 1 ? "1 item" : `${po.lines.length} items`;

    const partyName = po.supplier_name?.trim() || "Supplier";
    const pic = po.supplier_pic_name?.trim() || null;
    const termsLabel =
      po.supplier_payment_terms_days != null
        ? `Net ${po.supplier_payment_terms_days}d`
        : null;
    const secondaryLabel = termsLabel ?? (po.supplier_code?.trim() || null);

    let partySubtext: ReactNode;
    if (pic && secondaryLabel) {
      partySubtext = (
        <>
          <span>PIC: {pic}</span>
          {" · "}
          <span className="font-mono text-[10.5px]">{secondaryLabel}</span>
        </>
      );
    } else if (pic) {
      partySubtext = `PIC: ${pic}`;
    } else if (secondaryLabel) {
      partySubtext = secondaryLabel;
    }

    const creatorName = po.created_by_name?.trim() || "Staff";
    const creatorCreatedLabel = po.created_at ? formatDateTimeId(po.created_at) : null;

    const cardMeta =
      [
        po.expected_delivery_date ? `ETA ${po.expected_delivery_date}` : null,
        po.approved_by_name ? `Approved by ${po.approved_by_name}` : null,
      ]
        .filter(Boolean)
        .join(" · ") || null;

    return {
      id: po.id,
      detailHref: `/purchasing/orders/${po.id}`,
      documentNumber: po.po_number,
      documentSubtext: po.branch_name ?? undefined,
      partyName,
      partyTitle: [partyName, pic ? `PIC: ${pic}` : null, termsLabel].filter(Boolean).join(" · "),
      partyAvatarSrc: po.supplier_avatar_data_url ?? null,
      partySubtext,
      partySubtextMono: !pic && Boolean(secondaryLabel),
      middleCell: (
        <div className="font-mono">
          <p className="text-ink">
            {itemLabel} · Qty {totalOrderedQty}
          </p>
          {totalReceivedQty > 0 ? (
            <p className="mt-0.5 text-[10.5px] text-muted">
              Received {totalReceivedQty}/{totalOrderedQty}
            </p>
          ) : po.expected_delivery_date ? (
            <p className="mt-0.5 text-[10.5px] text-muted">
              ETA {po.expected_delivery_date}
            </p>
          ) : null}
        </div>
      ),
      creatorName,
      creatorTitle: creatorCreatedLabel ? `${creatorName} · ${creatorCreatedLabel}` : creatorName,
      creatorAvatarSrc: po.created_by_avatar_data_url ?? null,
      creatorSubtext: creatorCreatedLabel ?? undefined,
      totalAmount: formatIdr(po.total_amount),
      statusLabel: formatEnumLabel(po.status),
      statusTone: resolvePurchaseOrderBadgeTone(po.status),
      actions: buildPurchaseOrderRowActions({
        order: po,
        canSubmit,
        submitting,
        downloadingPdf,
        onEditPo,
        onCancelPo,
        onClosePo,
        onPrintPo,
        onDownloadPdfPo,
        onDuplicatePo,
        onCreateBillPo,
        onWhatsappPo,
        onEmailPo,
        onSubmitPo,
      }),
      actionsAriaLabel: `Actions for PO ${po.po_number}`,
      actionsTitle: "Purchase order actions",
      cardActionsAriaLabel: `Quick actions for PO ${po.po_number}`,
      cardSubtitle: [partyName, pic ? `PIC: ${pic}` : null, po.branch_name?.trim() || null]
        .filter(Boolean)
        .join(" · "),
      cardMeta,
      cardBreakdown: formatDocumentBreakdownLabel(subtotal, taxAmount) ?? undefined,
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · Qty {totalOrderedQty}
          {totalReceivedQty > 0 ? ` · Received ${totalReceivedQty}/${totalOrderedQty}` : ""}
        </span>
      ),
    };
  });

  const sortConfig: ErpDocumentTableSortConfig<PurchaseOrderSortKey> | undefined = sort
    ? {
        ...sort,
        columns: {
          document: "number",
          party: "supplier",
          creator: "creator",
          total: "total",
          status: "status",
        },
      }
    : undefined;

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={sortConfig}
      emptyMessage={
        isFiltered
          ? "No Purchase Orders match the current filter."
          : "No Purchase Orders found in this scope."
      }
      documentHeader="Order"
      partyHeader="Supplier"
      middleHeader="Items / Receiving"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
