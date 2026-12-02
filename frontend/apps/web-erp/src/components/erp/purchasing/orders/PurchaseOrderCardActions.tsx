"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import {
  ErpCancelDraftButton,
  ErpDocumentCardFooter,
  ErpEditDraftButton,
  ErpEmailButton,
  ErpPrintPdfButton,
  ErpWhatsappButton,
} from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface PurchaseOrderCardActionsProps {
  po: PurchaseOrderDto;
  isApproved: boolean;
  canSubmit: boolean;
  submitting: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function PurchaseOrderCardActions({
  po,
  isApproved,
  canSubmit,
  submitting,
  onEditPo,
  onCancelPo,
  onPrintPo,
  onWhatsappPo,
  onEmailPo,
  onSubmitPo,
}: PurchaseOrderCardActionsProps) {
  const isDraft = canSubmit && po.status === "DRAFT";

  return (
    <ErpDocumentCardFooter
      left={
        <>
          {isDraft ? (
            <>
              <ErpEditDraftButton disabled={submitting} onClick={() => onEditPo(po)} />
              <ErpCancelDraftButton disabled={submitting} onClick={() => onCancelPo(po)} />
            </>
          ) : null}

          <ErpPrintPdfButton
            label={isApproved ? "Print / PDF" : "Preview Draft"}
            disabled={submitting}
            onClick={() => onPrintPo(po)}
            title={
              isApproved
                ? "Print or save PO as PDF"
                : "Preview or print with status watermark before approval"
            }
          />

          {canSubmit ? (
            <>
              <ErpWhatsappButton
                disabled={submitting || !isApproved}
                onClick={() => onWhatsappPo(po)}
                title={
                  isApproved
                    ? "Generate a signed PO PDF link and share via WhatsApp"
                    : "Available once the PO is APPROVED"
                }
              />
              <ErpEmailButton
                disabled={submitting || !isApproved}
                onClick={() => onEmailPo(po)}
                title={
                  isApproved
                    ? "Send the PO with PDF attachment by email"
                    : "Available once the PO is APPROVED"
                }
              />
            </>
          ) : null}
        </>
      }
      right={
        isDraft ? (
          <ErpButton
            size="sm"
            disabled={submitting}
            onClick={() => onSubmitPo(po.id)}
            className="px-3.5"
          >
            Submit for Approval
          </ErpButton>
        ) : null
      }
    />
  );
}
