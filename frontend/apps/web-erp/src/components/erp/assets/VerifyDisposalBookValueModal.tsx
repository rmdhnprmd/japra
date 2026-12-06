"use client";

import type { AssetDisposalRecord } from "@japra/api-contract";
import { useState } from "react";
import { ErpFormField, ErpTextarea } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalChrome";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { formatIdr } from "@/lib/workspace/formatters";

export function VerifyDisposalBookValueModal({
  disposal,
  onClose,
  onConfirm,
}: {
  disposal: AssetDisposalRecord | null;
  onClose: () => void;
  onConfirm: (disposal: AssetDisposalRecord, notes: string) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!disposal) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!disposal) return;
    setSubmitting(true);
    try {
      const ok = await onConfirm(disposal, notes.trim());
      if (ok) {
        setNotes("");
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ErpModal open={Boolean(disposal)} onClose={onClose} ariaLabel="Verify Disposal Book Value" panelClassName="max-w-md">
      <ErpModalFrame
        eyebrow={`STAGE 2 · ${disposal.disposal_number}`}
        title="Verify Asset Book Value"
        subtitle={`${disposal.asset_code ?? ""} · ${disposal.asset_name ?? ""}`}
        onClose={onClose}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div className="space-y-1.5 rounded-xl border border-line bg-bg p-3">
            <div className="flex justify-between">
              <span className="text-muted">Acquisition Cost</span>
              <span className="font-mono text-ink">{formatIdr(disposal.acquisition_cost_snapshot)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Accumulated Depreciation</span>
              <span className="font-mono text-muted">{formatIdr(disposal.accumulated_depreciation_snapshot)}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold">
              <span className="text-ink">Net Book Value at Disposal</span>
              <span className="font-mono text-accent">{formatIdr(disposal.book_value_at_disposal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Proceeds ({disposal.disposal_reason})</span>
              <span className="font-mono text-ink">{formatIdr(disposal.disposal_proceeds)}</span>
            </div>
          </div>

          <ErpFormField label="Accountant Verification Notes">
            <ErpTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Book value matches GL 1501 - 1502." />
          </ErpFormField>

          <ErpModalFooter
            onCancel={onClose}
            submitLabel={submitting ? "Verifying..." : "Verify Book Value & Submit"}
            submitTone="accent"
            submitting={submitting}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
