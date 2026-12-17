"use client";

import type { PurchaseRfqDetailDto } from "@japra/api-contract";
import { useEffect, useState, type FormEvent } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import type { AwardPurchaseRfqPayload } from "@/lib/workspace/client/purchasing/rfqs";
import { formatIdr } from "@/lib/workspace/formatters";

interface AwardRfqModalProps {
  open: boolean;
  rfq: PurchaseRfqDetailDto | null;
  initialSupplierId?: string | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (rfqId: string, payload: AwardPurchaseRfqPayload) => Promise<void>;
}

export function AwardRfqModal({
  open,
  rfq,
  initialSupplierId,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: AwardRfqModalProps) {
  const [supplierId, setSupplierId] = useState("");
  const [awardReason, setAwardReason] = useState("");
  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [notes, setNotes] = useState("");

  const quotedVendors = rfq?.vendors.filter((v) => v.quote_status === "QUOTED") ?? [];

  useEffect(() => {
    if (!open || !rfq) return;
    let active = true;
    async function syncDefaults() {
      if (!active || !rfq) return;
      const defaultId =
        initialSupplierId ||
        rfq.comparison.lowest_total_supplier_id ||
        rfq.vendors.find((v) => v.quote_status === "QUOTED")?.supplier_id ||
        "";
      setSupplierId(defaultId);
      setAwardReason("");
      setExpectedDelivery("");
      setNotes(`Awarded from RFQ ${rfq.rfq_number}`);
    }
    void syncDefaults();
    return () => {
      active = false;
    };
  }, [open, rfq, initialSupplierId]);

  const selectedVendor = quotedVendors.find((v) => v.supplier_id === supplierId);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rfq || !supplierId) return;
    await onSubmit(rfq.id, {
      supplier_id: supplierId,
      award_reason: awardReason.trim() || undefined,
      expected_delivery_date: expectedDelivery || undefined,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="award-rfq-modal-title"
      title="Award Winning Vendor & Create PO"
      titleBadge={rfq ? <ErpCodeBadge code={rfq.rfq_number} /> : undefined}
      subtitle="Generates a DRAFT Purchase Order using the winning vendor's quoted unit prices."
      closeDisabled={submitting}
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      footerLeading={
        selectedVendor?.quoted_total != null ? (
          <span className="font-mono text-xs text-muted">
            PO Total:{" "}
            <strong className="text-ink">
              {formatIdr(selectedVendor.quoted_total)}
            </strong>
          </span>
        ) : undefined
      }
      submitting={submitting}
      submitDisabled={!supplierId}
      submitLabel="Confirm Award & Create PO"
    >
      <div className="space-y-3.5 text-xs">
        <ErpFormField htmlFor="award-supplier" label="Winning Supplier *">
          <ErpSelect
            id="award-supplier"
            value={supplierId}
            disabled={submitting}
            onChange={(e) => setSupplierId(e.target.value)}
            className="mt-1 h-9 text-xs"
          >
            {quotedVendors.map((v) => (
              <option key={v.id} value={v.supplier_id}>
                {v.supplier_name} — {formatIdr(v.quoted_total ?? 0)}
                {v.lead_time_days !== null ? ` (${v.lead_time_days}d)` : ""}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="award-reason" label="Award Justification">
          <ErpTextarea
            id="award-reason"
            rows={2}
            maxLength={500}
            disabled={submitting}
            placeholder="e.g., Lowest total bid with fastest delivery lead time..."
            value={awardReason}
            onChange={(e) => setAwardReason(e.target.value)}
            className="mt-1 text-xs"
          />
        </ErpFormField>

        <ErpFormField htmlFor="award-delivery" label="Expected Delivery Date">
          <ErpInput
            id="award-delivery"
            type="date"
            disabled={submitting}
            value={expectedDelivery}
            onChange={(e) => setExpectedDelivery(e.target.value)}
            className="mt-1 h-9 text-xs"
          />
        </ErpFormField>

        <ErpFormField htmlFor="award-notes" label="PO Notes">
          <ErpTextarea
            id="award-notes"
            rows={2}
            maxLength={500}
            disabled={submitting}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 text-xs"
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
