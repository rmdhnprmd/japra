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
import type { RecordRfqVendorQuotePayload } from "@/lib/workspace/client/purchasing/rfqs";
import { formatIdr } from "@/lib/workspace/formatters";
import { buildVendorQuoteFormDefaults, RfqQuoteLinesEditor } from "./RfqQuoteLinesEditor";

interface RecordRfqQuoteModalProps {
  open: boolean;
  rfq: PurchaseRfqDetailDto | null;
  initialSupplierId?: string | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (rfqId: string, payload: RecordRfqVendorQuotePayload) => Promise<boolean>;
}

export function RecordRfqQuoteModal({
  open,
  rfq,
  initialSupplierId,
  submitting,
  errorMessage,
  onClose,
  onSubmit,
}: RecordRfqQuoteModalProps) {
  const [supplierId, setSupplierId] = useState("");
  const [quoteStatus, setQuoteStatus] = useState<"QUOTED" | "DECLINED">("QUOTED");
  const [quoteRef, setQuoteRef] = useState("");
  const [leadTimeDays, setLeadTimeDays] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [unitPrices, setUnitPrices] = useState<Record<string, string>>({});

  function applyVendor(targetSupId: string, doc: PurchaseRfqDetailDto) {
    const v = doc.vendors.find((x) => x.supplier_id === targetSupId) ?? doc.vendors[0];
    if (!v) return;
    const d = buildVendorQuoteFormDefaults(v, doc.lines);
    setSupplierId(d.supplierId);
    setQuoteStatus(d.quoteStatus);
    setQuoteRef(d.quoteRef);
    setLeadTimeDays(d.leadTimeDays);
    setPaymentTerms(d.paymentTerms);
    setValidUntil(d.validUntil);
    setNotes(d.notes);
    setUnitPrices(d.unitPrices);
  }

  useEffect(() => {
    if (!open || !rfq) return;
    let active = true;
    async function sync() {
      if (!active || !rfq) return;
      applyVendor(initialSupplierId || rfq.vendors[0]?.supplier_id || "", rfq);
    }
    void sync();
    return () => {
      active = false;
    };
  }, [open, rfq, initialSupplierId]);

  const previewTotal =
    rfq && quoteStatus === "QUOTED"
      ? rfq.lines.reduce((s, l) => s + l.qty_requested * Math.max(0, Number(unitPrices[l.id]) || 0), 0)
      : 0;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rfq || !supplierId) return;
    await onSubmit(rfq.id, {
      supplier_id: supplierId,
      quote_status: quoteStatus,
      quote_reference: quoteRef.trim() || undefined,
      lead_time_days: leadTimeDays.trim() !== "" ? Number(leadTimeDays) : undefined,
      payment_terms_notes: paymentTerms.trim() || undefined,
      valid_until: validUntil || undefined,
      notes: notes.trim() || undefined,
      line_quotes:
        quoteStatus === "QUOTED"
          ? rfq.lines.map((l) => ({ rfq_line_id: l.id, quoted_unit_price: Number(unitPrices[l.id]) || 0 }))
          : undefined,
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="record-rfq-quote-modal-title"
      title="Record / Update Vendor Quote"
      titleBadge={rfq ? <ErpCodeBadge code={rfq.rfq_number} /> : undefined}
      closeDisabled={submitting}
      panelClassName="w-full max-w-2xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      footerLeading={
        quoteStatus === "QUOTED" ? (
          <span className="font-mono text-xs text-muted">
            Quoted Total: <strong className="text-ink">{formatIdr(previewTotal)}</strong>
          </span>
        ) : undefined
      }
      submitting={submitting}
      submitDisabled={
        !supplierId ||
        (quoteStatus === "QUOTED" && Boolean(rfq?.lines.some((l) => unitPrices[l.id]?.trim() === "")))
      }
      submitLabel="Save Vendor Quote"
    >
      <div className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor="quote-vendor" label="Invited Supplier *">
            <ErpSelect
              id="quote-vendor"
              value={supplierId}
              disabled={submitting}
              onChange={(e) => rfq && applyVendor(e.target.value, rfq)}
              className="mt-1 h-9 text-xs"
            >
              {rfq?.vendors.map((v) => (
                <option key={v.id} value={v.supplier_id}>
                  {v.supplier_name} ({v.quote_status})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField htmlFor="quote-status" label="Response Status">
            <ErpSelect
              id="quote-status"
              value={quoteStatus}
              disabled={submitting}
              onChange={(e) => setQuoteStatus(e.target.value as "QUOTED" | "DECLINED")}
              className="mt-1 h-9 text-xs"
            >
              <option value="QUOTED">Quoted (Submit Prices)</option>
              <option value="DECLINED">Declined to Quote</option>
            </ErpSelect>
          </ErpFormField>
          <ErpFormField htmlFor="quote-ref" label="Vendor Quote Ref">
            <ErpInput
              id="quote-ref"
              value={quoteRef}
              disabled={submitting}
              placeholder="e.g., Q-VENDOR-099"
              onChange={(e) => setQuoteRef(e.target.value)}
              className="mt-1 h-9 text-xs"
            />
          </ErpFormField>
          <ErpFormField htmlFor="quote-lead" label="Lead Time (Days)">
            <ErpInput
              id="quote-lead"
              type="number"
              min="0"
              value={leadTimeDays}
              disabled={submitting}
              onChange={(e) => setLeadTimeDays(e.target.value)}
              className="mt-1 h-9 text-xs"
            />
          </ErpFormField>
        </div>
        {quoteStatus === "QUOTED" && rfq ? (
          <RfqQuoteLinesEditor
            lines={rfq.lines}
            unitPrices={unitPrices}
            disabled={submitting}
            onChangePrice={(id, val) => setUnitPrices((p) => ({ ...p, [id]: val }))}
          />
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor="quote-terms" label="Payment Terms">
            <ErpInput
              id="quote-terms"
              value={paymentTerms}
              disabled={submitting}
              placeholder="e.g., NET 30"
              onChange={(e) => setPaymentTerms(e.target.value)}
              className="mt-1 h-9 text-xs"
            />
          </ErpFormField>
          <ErpFormField htmlFor="quote-valid" label="Valid Until">
            <ErpInput
              id="quote-valid"
              type="date"
              value={validUntil}
              disabled={submitting}
              onChange={(e) => setValidUntil(e.target.value)}
              className="mt-1 h-9 text-xs"
            />
          </ErpFormField>
        </div>
        <ErpFormField htmlFor="quote-notes" label="Notes">
          <ErpTextarea
            id="quote-notes"
            rows={2}
            value={notes}
            disabled={submitting}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 text-xs"
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
