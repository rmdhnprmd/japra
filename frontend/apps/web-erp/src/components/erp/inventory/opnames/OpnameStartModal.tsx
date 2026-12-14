"use client";

import { ClipboardCheck, Play } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
  ErpSplitFormSection,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpSelectableChip,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { OPNAME_SESSION_NOTE_PRESETS } from "./opnameUtils";

interface OpnameStartModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onStart: (notes: string) => Promise<boolean>;
}

export function OpnameStartModal({
  open,
  submitting,
  onClose,
  onStart,
}: OpnameStartModalProps) {
  const [notes, setNotes] = useState("");

  function handleExited() {
    setNotes("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    await onStart(notes.trim());
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={handleExited}
      title="Start Stock Opname"
      subtitle="Open a new physical count session for the active branch"
      titleId="opname-start-modal-title"
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={submitting ? "Starting Session..." : "Start Session"}
      submitIcon={<Play className="size-3.5" aria-hidden />}
      footerLeading={<span>Opens count sheet immediately</span>}
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <ErpSplitFormSection
          title="Session Scope"
          description="Choose a quick preset or describe what this physical count covers."
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Session note presets">
              {OPNAME_SESSION_NOTE_PRESETS.map((preset) => {
                const selected = notes.trim() === preset;
                return (
                  <ErpSelectableChip
                    key={preset}
                    selected={selected}
                    disabled={submitting}
                    onClick={() => setNotes(selected ? "" : preset)}
                  >
                    {preset}
                  </ErpSelectableChip>
                );
              })}
            </div>

            <ErpFormField
              htmlFor="opname-start-notes"
              label="Session Notes"
              hint="Optional — helps auditors and approvers identify the cycle or aisle scope."
              labelAction={
                <span className="font-mono text-[11px] tabular-nums text-muted">
                  {notes.length}/500
                </span>
              }
            >
              <ErpTextarea
                id="opname-start-notes"
                name="opname_notes"
                rows={3}
                maxLength={500}
                rounded="xl"
                noMargin
                disabled={submitting}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Monthly cycle count — Beverage & dry goods rack"
                className={ERP_SPLIT_TEXTAREA_CLASS}
              />
            </ErpFormField>
          </div>
        </ErpSplitFormSection>

        <section className="py-5 first:pt-0 last:pb-0">
          <ErpGovernanceNote
            icon={ClipboardCheck}
            tone="accent"
            title="Timestamped Per-SKU Snapshots"
          >
            Each SKU count records a live system-stock snapshot at the exact moment it is
            logged, then routes to Approval Inbox before posting GL adjustments.
          </ErpGovernanceNote>
        </section>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
