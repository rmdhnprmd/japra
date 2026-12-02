"use client";

import type { CreditNoteDto, CreditNoteStatus } from "@japra/api-contract";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "../shared/salesDocumentUtils";
import { buildCreditNoteRowActions } from "./buildCreditNoteRowActions";

interface CreditNotesListProps {
  notes: CreditNoteDto[];
  isFiltered?: boolean;
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
  downloadingCnId?: string | null;
  onPreviewPrint: (cn: CreditNoteDto) => void;
  onDownloadPdf: (cn: CreditNoteDto) => void;
  onSubmitCn: (cnId: string) => Promise<void>;
  onPostReversal: (cnId: string) => Promise<void>;
}

function getCreditNoteBadgeTone(status: CreditNoteStatus): ErpStatusBadgeTone {
  if (status === "REJECTED") return "danger";
  if (status === "PENDING_APPROVAL") return "warning";
  if (status === "APPROVED") return "sky";
  if (status === "POSTED") return "mint";
  return "neutral";
}

export function CreditNotesList({
  notes,
  isFiltered = false,
  canCreate,
  canPost,
  submitting,
  downloadingCnId = null,
  onPreviewPrint,
  onDownloadPdf,
  onSubmitCn,
  onPostReversal,
}: CreditNotesListProps) {
  if (notes.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered ? "No Credit Notes match the current filter." : "No Credit Notes found."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {notes.map((cn) => {
        const badgeTone = getCreditNoteBadgeTone(cn.status);
        const subtotal = cn.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
        const { taxAmount } = computeSalesCardAmounts(cn.total_amount, subtotal);
        const breakdown = formatSalesBreakdownLabel(subtotal, taxAmount);
        const totalQty = cn.lines.reduce((sum, line) => sum + line.qty, 0);
        const itemLabel = cn.lines.length === 1 ? "1 item" : `${cn.lines.length} items`;
        const detailHref = `/sales/credit-notes/${cn.id}`;

        const quickActions = buildCreditNoteRowActions({
          creditNote: cn,
          canCreate,
          canPost,
          submitting,
          isDownloading: downloadingCnId === cn.id,
          onPreviewPrint,
          onDownloadPdf,
          onSubmitCn,
          onPostReversal,
        });

        return (
          <ErpDocumentCard
            key={cn.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {cn.cn_number}
              </Link>
            }
            badges={<ErpStatusBadge tone={badgeTone}>{formatEnumLabel(cn.status)}</ErpStatusBadge>}
            subtitle={
              <>
                {cn.customer_name ?? "Customer"}
                {cn.branch_name ? ` · ${cn.branch_name}` : ""}
                {cn.invoice_number ? ` · Invoice: ${cn.invoice_number}` : ""}
              </>
            }
            meta={
              <>
                Created {formatDateTimeId(cn.created_at)} by {cn.created_by_name ?? "Staff"}
                {cn.approved_by_name ? ` · Approved by ${cn.approved_by_name}` : ""}
                {cn.reason ? ` · Reason: ${cn.reason}` : ""}
              </>
            }
            totalAmount={formatIdr(cn.total_amount)}
            breakdown={breakdown}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · Qty {totalQty} · Return {cn.return_received_at ? "Received" : "Pending"}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for Credit Note ${cn.cn_number}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
    </div>
  );
}
