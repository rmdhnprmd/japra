"use client";

import { useState, type FormEvent } from "react";
import { FileCheck2 } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface TaxAmendmentFilingFormProps {
  recordId: string;
  submitting: boolean;
  onFile: (bpeNumber: string, notes?: string) => Promise<void>;
}

/**
 * Form to record official DJP Bukti Penerimaan Elektronik (BPE) receipt on an SPT Pembetulan record.
 */
export function TaxAmendmentFilingForm({
  recordId,
  submitting,
  onFile,
}: TaxAmendmentFilingFormProps) {
  const [bpeNumber, setBpeNumber] = useState("");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const bpe = bpeNumber.trim();
    if (!bpe) return;
    await onFile(bpe, notes.trim() || undefined);
    setBpeNumber("");
    setNotes("");
  }

  return (
    <ErpFormSectionCard
      icon={FileCheck2}
      title="Record BPE Filing Receipt"
      description="After submitting the exported SPT Pembetulan CSV in DJP e-Faktur / Coretax, record the official BPE reference."
      headerBorder={false}
    >
      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor={`tax-amend-bpe-${recordId}`} label="BPE Receipt Number">
            <ErpInput
              id={`tax-amend-bpe-${recordId}`}
              name="bpe_number"
              required
              noMargin
              mono
              value={bpeNumber}
              onChange={(e) => setBpeNumber(e.target.value)}
              placeholder="e.g. BPE-2026-881092"
              disabled={submitting}
            />
          </ErpFormField>
          <ErpFormField htmlFor={`tax-amend-notes-${recordId}`} label="Filing Notes (optional)">
            <ErpInput
              id={`tax-amend-notes-${recordId}`}
              name="filing_notes"
              noMargin
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Submission notes or reporter reference..."
              disabled={submitting}
            />
          </ErpFormField>
        </div>
        <div className="flex justify-end">
          <ErpButton
            type="submit"
            variant="cta"
            size="sm"
            disabled={submitting || !bpeNumber.trim()}
          >
            {submitting ? "Recording..." : "Mark Filed"}
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
