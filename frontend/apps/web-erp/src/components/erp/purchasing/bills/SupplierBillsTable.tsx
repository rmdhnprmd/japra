"use client";

import type { SupplierBillDto } from "@japra/api-contract";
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
import { buildSupplierBillRowActions } from "./buildSupplierBillRowActions";
import {
  formatSupplierBillRef,
  resolveSupplierBillBadgeTone,
  type SupplierBillSortKey,
} from "./supplierBillsWorkspaceUtils";

interface SupplierBillsTableProps {
  bills: SupplierBillDto[];
  canSubmit: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  isFiltered?: boolean;
  onEditBill: (bill: SupplierBillDto) => void;
  onCancelBill: (bill: SupplierBillDto) => void;
  onSubmitBill: (bill: SupplierBillDto) => void;
  onPrintBill?: (bill: SupplierBillDto) => void;
  onDownloadPdfBill?: (bill: SupplierBillDto) => void;
  sort?: Omit<ErpDocumentTableSortConfig<SupplierBillSortKey>, "columns">;
}

export function SupplierBillsTable({
  bills,
  canSubmit,
  submitting,
  downloadingPdf = false,
  isFiltered = false,
  onEditBill,
  onCancelBill,
  onSubmitBill,
  onPrintBill,
  onDownloadPdfBill,
  sort,
}: SupplierBillsTableProps) {

  const rows: ErpDocumentTableListRow[] = bills.map((bill) => {
    const subtotal = bill.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
    const { taxAmount } = computeDocumentCardAmounts(bill.total_amount, subtotal);
    const itemLabel = bill.lines.length === 1 ? "1 item" : `${bill.lines.length} items`;

    const partyName = bill.supplier_name?.trim() || "Supplier";
    const pic = bill.supplier_pic_name?.trim() || null;
    const termsLabel =
      bill.supplier_payment_terms_days != null
        ? `Net ${bill.supplier_payment_terms_days}d`
        : null;
    const secondaryLabel = termsLabel ?? (bill.supplier_code?.trim() || null);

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

    const middleSubtext = bill.vendor_invoice_no
      ? `Inv: ${bill.vendor_invoice_no}`
      : bill.tax_invoice_no
        ? `Faktur: ${bill.tax_invoice_no}`
        : !bill.po_number
          ? "Direct Bill"
          : null;

    const creatorName = bill.created_by_name?.trim() || "Staff";
    const creatorCreatedLabel = bill.created_at ? formatDateTimeId(bill.created_at) : null;
    const debitedAmount = bill.debited_amount ?? 0;
    const settlementSubtextParts = [
      bill.paid_amount > 0 ? `Paid ${formatIdr(bill.paid_amount)}` : null,
      debitedAmount > 0 ? `Debited ${formatIdr(debitedAmount)}` : null,
    ].filter(Boolean);

    return {
      id: bill.id,
      detailHref: `/purchasing/bills/${bill.id}`,
      documentNumber: bill.bill_number,
      documentBadge: bill.po_number ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          PO {bill.po_number}
        </span>
      ) : undefined,
      documentSubtext: bill.branch_name ?? undefined,
      partyName,
      partyTitle: [partyName, pic ? `PIC: ${pic}` : null, termsLabel].filter(Boolean).join(" · "),
      partyAvatarSrc: bill.supplier_avatar_data_url ?? null,
      partySubtext,
      partySubtextMono: !pic && Boolean(secondaryLabel),
      middleCell: (
        <div className="font-mono">
          <p className="text-ink">
            Due {bill.due_date ?? "—"} · {itemLabel}
          </p>
          {middleSubtext ? (
            <p className="mt-0.5 text-[10.5px] text-muted">{middleSubtext}</p>
          ) : null}
        </div>
      ),
      creatorName,
      creatorTitle: creatorCreatedLabel ? `${creatorName} · ${creatorCreatedLabel}` : creatorName,
      creatorAvatarSrc: bill.created_by_avatar_data_url ?? null,
      creatorSubtext: creatorCreatedLabel ?? undefined,
      totalAmount: formatIdr(bill.total_amount),
      totalSubtext:
        settlementSubtextParts.length > 0 && bill.status !== "PAID"
          ? settlementSubtextParts.join(" · ")
          : undefined,
      statusLabel: formatEnumLabel(bill.status),
      statusTone: resolveSupplierBillBadgeTone(bill.status),
      actions: buildSupplierBillRowActions({
        bill,
        canSubmit,
        submitting,
        downloadingPdf,
        onEditBill,
        onCancelBill,
        onSubmitBill,
        onPrintBill,
        onDownloadPdfBill,
      }),
      actionsAriaLabel: `Actions for bill ${bill.bill_number}`,
      actionsTitle: "Supplier bill actions",
      cardActionsAriaLabel: `Quick actions for bill ${bill.bill_number}`,
      cardSubtitle: [partyName, pic ? `PIC: ${pic}` : null, bill.branch_name?.trim() || null]
        .filter(Boolean)
        .join(" · "),
      cardMeta: <span className="font-mono text-[10.5px]">{formatSupplierBillRef(bill)}</span>,
      cardBreakdown: formatDocumentBreakdownLabel(subtotal, taxAmount) ?? undefined,
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          Due {bill.due_date ?? "—"}
          {settlementSubtextParts.length > 0
            ? ` · ${settlementSubtextParts.join(" · ")}`
            : ""}
        </span>
      ),
    };
  });

  const sortConfig: ErpDocumentTableSortConfig<SupplierBillSortKey> | undefined = sort
    ? {
        ...sort,
        columns: {
          document: "number",
          party: "supplier",
          middle: "due_date",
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
          ? "No Supplier Bills match the current filter."
          : "No Supplier Bills recorded yet."
      }
      documentHeader="Bill"
      partyHeader="Supplier"
      middleHeader="Due / Ref"
      creatorHeader="Created By"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
