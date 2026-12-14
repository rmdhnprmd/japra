"use client";

import { CalendarPlus, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { formatYearMonth } from "@/components/erp/finance/periods-claims/formatPeriodMonth";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function getCurrentYearMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

interface EnsurePeriodModalProps {
  open: boolean;
  onClose: () => void;
  submitting: boolean;
  onEnsurePeriod: (yearMonth: string) => Promise<boolean>;
}

/**
 * Quiet-luxury sheet modal to open or ensure an accounting period for the active branch scope.
 */
export function EnsurePeriodModal({
  open,
  onClose,
  submitting,
  onEnsurePeriod,
}: EnsurePeriodModalProps) {
  const [yearMonth, setYearMonth] = useState(getCurrentYearMonth);

  const trimmed = yearMonth.trim();
  const isValid = YEAR_MONTH_PATTERN.test(trimmed);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || submitting) return;
    const ok = await onEnsurePeriod(trimmed);
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={() => setYearMonth(getCurrentYearMonth())}
      title="Open Accounting Period"
      titleId="ensure-period-modal-title"
      subtitle="Ensure an accounting period record exists for the selected branch scope."
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={<CalendarPlus className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Ensuring..." : "Open / Ensure Period"}
      footerLeading="Idempotent: existing periods remain unchanged."
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-5">
          <ErpFormField
            htmlFor="ensure-period-ym"
            label="Period (YYYY-MM)"
            required
            labelAction={
              isValid ? (
                <span className="text-[11px] font-medium text-ink">
                  {formatYearMonth(trimmed)}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-muted">Format: YYYY-MM</span>
              )
            }
          >
            <ErpInput
              id="ensure-period-ym"
              name="period_year_month"
              required
              noMargin
              mono
              pattern="\d{4}-(0[1-9]|1[0-2])"
              placeholder="2026-12"
              value={yearMonth}
              disabled={submitting}
              onChange={(e) => setYearMonth(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpGovernanceNote
            icon={ShieldCheck}
            tone="muted"
            title="0-Override Pre-Lock Guards"
          >
            Opened periods remain active for posting until all 3 pre-lock guards pass (POS sync
            queue, stock opname concurrency, and inventory anomaly audits).
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
