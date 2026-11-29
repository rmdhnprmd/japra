"use client";

import type { CreditNoteDto, CreditNoteStatus } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/ErpDocumentCard";
import { ErpDocumentCardFooter } from "@/components/erp/shared/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "./salesDocumentUtils";

interface CreditNotesListProps {
  notes: CreditNoteDto[];
  isFiltered?: boolean;
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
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
        const showSubmitDraft = canCreate && cn.status === "DRAFT";
        const showPostReversal = canPost && cn.status === "APPROVED";

        return (
          <ErpDocumentCard
            key={cn.id}
            documentNumber={cn.cn_number}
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
                {` · Return Received: ${cn.return_received_at ? "Yes" : "Pending"}`}
                {cn.reason ? ` · Reason: ${cn.reason}` : ""}
              </>
            }
            totalAmount={formatIdr(cn.total_amount)}
            breakdown={breakdown}
            footer={
              showSubmitDraft || showPostReversal ? (
                <ErpDocumentCardFooter
                  right={
                    <>
                      {showSubmitDraft ? (
                        <ErpButton
                          size="sm"
                          disabled={submitting}
                          onClick={() => void onSubmitCn(cn.id)}
                          className="px-3.5"
                        >
                          Submit for Approval
                        </ErpButton>
                      ) : null}
                      {showPostReversal ? (
                        <ErpButton
                          variant="cta"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void onPostReversal(cn.id)}
                          className="px-3.5"
                        >
                          Post AR Reversal GL
                        </ErpButton>
                      ) : null}
                    </>
                  }
                />
              ) : null
            }
          >
            {cn.lines.map((line) => (
              <ErpDocumentCardLineRow
                key={line.id}
                sku={line.sku}
                name={line.product_name ?? "Credit Adjustment"}
                metrics={`${formatEnumLabel(line.return_condition)} · Qty: ${line.qty} · ${formatIdr(line.unit_price)}/unit · Total: ${formatIdr(line.line_total)}`}
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
