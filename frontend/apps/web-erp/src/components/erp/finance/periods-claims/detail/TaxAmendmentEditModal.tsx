"use client";

import type { TaxAmendmentDetailDto } from "@japra/api-contract";
import { Check, Receipt } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  isValidYearMonth,
  parseNonNegativeAmount,
  TAX_AMENDMENT_TYPE_META,
  TAX_AMENDMENT_TYPE_OPTIONS,
  type TaxAmendmentType,
} from "@/components/erp/finance/periods-claims/taxAmendmentFormUtils";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";

interface TaxAmendmentEditModalProps {
  open: boolean;
  record: TaxAmendmentDetailDto | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    original_period_ym: string;
    amended_period_ym: string;
    tax_type: TaxAmendmentType;
    dpp_amount: number;
    tax_amount: number;
    notes?: string | null;
  }) => Promise<boolean>;
}

/**
 * Quiet-luxury edit modal for unfiled SPT Pembetulan drafts.
 */
export function TaxAmendmentEditModal({
  open,
  record,
  submitting,
  onClose,
  onSave,
}: TaxAmendmentEditModalProps) {
  const [originalPeriod, setOriginalPeriod] = useState("");
  const [amendedPeriod, setAmendedPeriod] = useState("");
  const [taxType, setTaxType] = useState<TaxAmendmentType>("PPN");
  const [dppAmount, setDppAmount] = useState("");
  const [taxAmount, setTaxAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [prevOpen, setPrevOpen] = useState(false);
  const [prevRecord, setPrevRecord] = useState<TaxAmendmentDetailDto | null>(null);

  if (open !== prevOpen || record !== prevRecord) {
    setPrevOpen(open);
    setPrevRecord(record);
    if (open && record) {
      setOriginalPeriod(record.original_period_ym);
      setAmendedPeriod(record.amended_period_ym || record.original_period_ym);
      const normalizedType = (record.tax_type as TaxAmendmentType) || "PPN";
      setTaxType(
        normalizedType in TAX_AMENDMENT_TYPE_META ? normalizedType : "PPN",
      );
      setDppAmount(String(record.dpp_amount));
      setTaxAmount(String(record.tax_amount));
      setNotes(record.notes ?? "");
    }
  }

  const parsedDpp = parseNonNegativeAmount(dppAmount);
  const parsedTax = parseNonNegativeAmount(taxAmount);
  const isValid =
    isValidYearMonth(originalPeriod) &&
    isValidYearMonth(amendedPeriod) &&
    parsedDpp !== null &&
    parsedTax !== null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || parsedDpp === null || parsedTax === null || submitting) return;
    const ok = await onSave({
      original_period_ym: originalPeriod.trim(),
      amended_period_ym: amendedPeriod.trim(),
      tax_type: taxType,
      dpp_amount: parsedDpp,
      tax_amount: parsedTax,
      notes: notes.trim() || null,
    });
    if (ok) {
      onClose();
    }
  }

  const meta = TAX_AMENDMENT_TYPE_META[taxType];

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      title="Edit SPT Pembetulan Draft"
      titleId="tax-amendment-edit-modal-title"
      subtitle="Revise tax period, basis (DPP), or amended tax before filing with DJP BPE."
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={<Check className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Saving..." : "Save Changes"}
      footerLeading={
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Receipt className="size-3.5" aria-hidden />
          <span>{meta.hint}</span>
        </span>
      }
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-4">
          <ErpFormField htmlFor="tax-edit-type" label="Tax Type" required>
            <ErpSegmentedControl<TaxAmendmentType>
              id="tax-edit-type"
              ariaLabel="Tax obligation type"
              options={TAX_AMENDMENT_TYPE_OPTIONS}
              value={taxType}
              onChange={(next) => setTaxType(next)}
              disabled={submitting}
            />
          </ErpFormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="tax-edit-original-ym"
              label="Original Period (YYYY-MM)"
              required
            >
              <ErpInput
                id="tax-edit-original-ym"
                name="original_period_ym"
                required
                noMargin
                mono
                placeholder="2026-01"
                value={originalPeriod}
                disabled={submitting}
                onChange={(e) => setOriginalPeriod(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField
              htmlFor="tax-edit-amended-ym"
              label="Amended Return Period"
              required
            >
              <ErpInput
                id="tax-edit-amended-ym"
                name="amended_period_ym"
                required
                noMargin
                mono
                placeholder="2026-02"
                value={amendedPeriod}
                disabled={submitting}
                onChange={(e) => setAmendedPeriod(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="tax-edit-dpp" label="Tax Basis / DPP (IDR)" required>
              <ErpInput
                id="tax-edit-dpp"
                name="dpp_amount"
                type="number"
                min="0"
                step="0.01"
                required
                noMargin
                mono
                value={dppAmount}
                disabled={submitting}
                onChange={(e) => setDppAmount(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>

            <ErpFormField htmlFor="tax-edit-amount" label="Tax Amount (IDR)" required>
              <ErpInput
                id="tax-edit-amount"
                name="tax_amount"
                type="number"
                min="0"
                step="0.01"
                required
                noMargin
                mono
                value={taxAmount}
                disabled={submitting}
                onChange={(e) => setTaxAmount(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpFormField htmlFor="tax-edit-notes" label="Notes">
            <ErpTextarea
              id="tax-edit-notes"
              name="notes"
              rows={3}
              noMargin
              maxLength={500}
              value={notes}
              disabled={submitting}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional SPT Pembetulan rationale..."
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
