"use client";

import type { ApPaymentDto } from "@japra/api-contract";
import { Download, Eye, FileCheck, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";
import {
  resolveApPaymentTypeBadge,
  type ApPaymentSortKey,
} from "./apPaymentUtils";

interface ApPaymentsTableProps {
  payments: ApPaymentDto[];
  isFiltered?: boolean;
  downloadingPdf?: boolean;
  downloadingProofId?: string | null;
  onPreviewPrint: (payment: ApPaymentDto) => void;
  onDownloadPdf: (payment: ApPaymentDto) => void;
  onDownloadProof: (payment: ApPaymentDto) => void;
  sort?: Omit<ErpDocumentTableSortConfig<ApPaymentSortKey>, "columns">;
}

export function ApPaymentsTable({
  payments,
  isFiltered = false,
  downloadingPdf = false,
  downloadingProofId = null,
  onPreviewPrint,
  onDownloadPdf,
  onDownloadProof,
  sort,
}: ApPaymentsTableProps) {
  const router = useRouter();

  const rows: ErpDocumentTableListRow[] = payments.map((p) => {
    const partyName = p.supplier_name?.trim() || "Supplier";
    const pic = p.supplier_pic_name?.trim() || null;
    const payerName = p.paid_by_name?.trim() || "Finance";
    const typeBadge = resolveApPaymentTypeBadge(p.payment_type);
    const billsLabel =
      p.bill_numbers && p.bill_numbers.length > 0
        ? p.bill_numbers.length <= 2
          ? p.bill_numbers.join(", ")
          : `${p.bill_numbers[0]} +${p.bill_numbers.length - 1} bills`
        : p.po_number
          ? `PO ${p.po_number}`
          : "General Advance";

    const actions: ErpRowActionItem[] = [
      {
        id: "view",
        label: "View Detail",
        icon: Eye,
        onSelect: () => router.push(`/purchasing/payments/${p.id}`),
      },
      {
        id: "print",
        label: "Print / PDF",
        icon: Printer,
        onSelect: () => onPreviewPrint(p),
      },
      {
        id: "download-pdf",
        label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: downloadingPdf,
        onSelect: () => onDownloadPdf(p),
      },
    ];

    if (p.has_payment_proof) {
      actions.push({
        id: "download-proof",
        label:
          downloadingProofId === p.id
            ? "Downloading Proof..."
            : "Download Transfer Proof",
        icon: FileCheck,
        disabled: downloadingProofId === p.id,
        onSelect: () => onDownloadProof(p),
      });
    }

    return {
      id: p.id,
      detailHref: `/purchasing/payments/${p.id}`,
      documentNumber: p.payment_number,
      documentBadge: p.payment_date ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          {formatDateId(p.payment_date)}
        </span>
      ) : undefined,
      documentSubtext: [p.branch_name, p.cash_bank_account_name]
        .filter(Boolean)
        .join(" · "),
      partyName,
      partyTitle: [partyName, pic ? `PIC: ${pic}` : null]
        .filter(Boolean)
        .join(" · "),
      partyAvatarSrc: p.supplier_avatar_data_url ?? null,
      partySubtext: pic ? `PIC: ${pic}` : p.supplier_code ?? undefined,
      partySubtextMono: !pic && Boolean(p.supplier_code),
      middleCell: (
        <div className="flex flex-col items-start gap-1">
          <ErpStatusBadge
            tone={typeBadge.tone}
            shape="rounded"
            className="whitespace-nowrap border-transparent px-1.5 font-normal"
          >
            {typeBadge.label}
          </ErpStatusBadge>
          <span className="max-w-[14rem] truncate font-mono text-[10.5px] text-muted">
            {billsLabel}
          </span>
        </div>
      ),
      creatorName: payerName,
      creatorSubtext: p.transfer_reference
        ? `Ref: ${p.transfer_reference}`
        : undefined,
      totalAmount: formatIdr(p.paid_amount),
      totalSubtext:
        p.unallocated_amount > 0.0001
          ? `Credit 1125: ${formatIdr(p.unallocated_amount)}`
          : p.allocated_amount > 0
            ? `Allocated: ${formatIdr(p.allocated_amount)}`
            : undefined,
      statusLabel: formatEnumLabel(p.status),
      statusTone: resolveErpStatusTone(p.status),
      actions,
      actionsAriaLabel: `Actions for AP Payment ${p.payment_number}`,
      actionsTitle: "AP Payment actions",
      cardActionsAriaLabel: `Quick actions for AP Payment ${p.payment_number}`,
      cardSubtitle: [partyName, p.branch_name, p.cash_bank_account_name]
        .filter(Boolean)
        .join(" · "),
      cardMeta: (
        <span className="font-mono text-[10.5px]">
          {p.payment_date ? formatDateId(p.payment_date) : "—"} · {billsLabel}
        </span>
      ),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {p.unallocated_amount > 0.0001
            ? `Unallocated ${formatIdr(p.unallocated_amount)}`
            : `${p.allocations_count ?? 0} bill(s)`}
        </span>
      ),
    };
  });

  const sortConfig: ErpDocumentTableSortConfig<ApPaymentSortKey> | undefined =
    sort
      ? {
          ...sort,
          columns: {
            document: "number",
            party: "supplier",
            total: "paid",
          },
        }
      : undefined;

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={sortConfig}
      emptyMessage={
        isFiltered
          ? "No AP Payments match the current filter."
          : "No AP Payments or Supplier Deposits recorded yet."
      }
      documentHeader="Payment Voucher"
      partyHeader="Supplier"
      middleHeader="Type & Allocation"
      creatorHeader="Paid By"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
