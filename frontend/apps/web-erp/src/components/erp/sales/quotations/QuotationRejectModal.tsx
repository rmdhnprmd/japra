"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { XCircle } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface QuotationRejectModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onConfirm: (quotationId: string, rejectionReason: string) => Promise<boolean>;
}

/**
 * Confirmation sheet requiring an audit-ready rejection reason before marking a Sent quotation REJECTED.
 */
export function QuotationRejectModal({
  open,
  quotation,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onConfirm,
}: QuotationRejectModalProps) {
  return (
    <QuotationRejectModalInner
      key={quotation?.id ?? "empty"}
      open={open}
      quotation={quotation}
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      onConfirm={onConfirm}
    />
  );
}

function QuotationRejectModalInner({
  open,
  quotation,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onConfirm,
}: QuotationRejectModalProps) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quotation) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError("Enter a rejection reason before confirming.");
      return;
    }
    setLocalError(null);
    await onConfirm(quotation.id, trimmed);
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title="Mark Quotation Rejected"
      titleId="reject-quotation-modal-title"
      titleBadge={
        quotation ? (
          <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted">
            {quotation.quotation_number}
          </span>
        ) : undefined
      }
      subtitle="Record why the customer declined this quotation for sales pipeline audit."
      panelClassName="w-full max-w-lg"
      errorMessage={localError ?? errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      submitLabel={submitting ? "Rejecting..." : "Mark Rejected"}
      submitIcon={<XCircle className="size-3.5" aria-hidden />}
      submitVariant="danger"
      submitting={submitting}
      submitDisabled={!quotation}
    >
      {quotation ? (
        <ErpSplitFormCanvas>
          <section className="pb-5">
            <ErpSheetSummaryStrip
              items={[
                {
                  label: "Customer",
                  value: quotation.customer_name?.trim() || "Customer",
                },
                {
                  label: "Quoted Total",
                  value: formatIdr(quotation.total_amount),
                  mono: true,
                },
                {
                  label: "Valid Until",
                  value: quotation.valid_until ?? "—",
                  mono: true,
                },
              ]}
            />
          </section>

          <section className="py-5">
            <ErpFormField
              label="Rejection Reason"
              htmlFor="quotation-rejection-reason"
              required
              hint="E.g. competitor pricing, budget postponed, or specification mismatch."
            >
              <ErpTextarea
                id="quotation-rejection-reason"
                name="rejection_reason"
                rows={3}
                maxLength={500}
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Enter customer feedback or rejection reason..."
                className={ERP_SPLIT_TEXTAREA_CLASS}
              />
            </ErpFormField>
          </section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={XCircle}
              tone="muted"
              title="Terminal Quotation Outcome"
            >
              Marking this quotation <span className="font-mono font-semibold">REJECTED</span> closes it
              from Sales Order conversion while keeping full quotation history for win/loss reporting.
            </ErpGovernanceNote>
          </section>
        </ErpSplitFormCanvas>
      ) : null}
    </ErpSheetModal>
  );
}
