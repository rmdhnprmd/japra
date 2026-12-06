"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { PeriodCard } from "@/components/erp/finance/periods-claims/PeriodCard";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface PeriodsPanelProps {
  periods: AccountingPeriodDto[];
  canDirectLock: boolean;
  canRequestLock: boolean;
  canEnsure?: boolean;
  submitting: boolean;
  onEnsurePeriod: (yearMonth: string) => Promise<void>;
  onLockPeriod: (periodId: string) => Promise<void>;
  onRequestLock: (periodId: string) => Promise<void>;
}

export function PeriodsPanel({
  periods,
  canDirectLock,
  canRequestLock,
  canEnsure = true,
  submitting,
  onEnsurePeriod,
  onLockPeriod,
  onRequestLock,
}: PeriodsPanelProps) {
  const [newYm, setNewYm] = useState(() => new Date().toISOString().slice(0, 7));

  async function handleEnsure(e: FormEvent) {
    e.preventDefault();
    await onEnsurePeriod(newYm);
  }

  return (
    <div className="space-y-4">
      {canEnsure ? (
        <form onSubmit={handleEnsure}>
          <ErpFormSectionCard title="Open / Ensure Accounting Period" headerBorder={false}>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <ErpFormField
                htmlFor="ensure-period-ym"
                label="Period (YYYY-MM):"
                labelTone="muted"
                className="flex flex-wrap items-center gap-3"
              >
                <ErpInput
                  id="ensure-period-ym"
                  name="period_year_month"
                  required
                  noMargin
                  mono
                  pattern="\d{4}-\d{2}"
                  value={newYm}
                  onChange={(e) => setNewYm(e.target.value)}
                  className="w-32 py-1.5"
                />
              </ErpFormField>
              <ErpButton
                type="submit"
                variant="secondary"
                size="sm"
                disabled={submitting}
                className="bg-surface-2 font-semibold"
              >
                Open / Ensure Period
              </ErpButton>
            </div>
          </ErpFormSectionCard>
        </form>
      ) : null}

      <div className="space-y-3">
        {periods.length === 0 ? (
          <ErpStatusBox message='No accounting periods recorded in this scope. Use the "Open / Ensure Period" form above to open one.' />
        ) : (
          periods.map((period) => (
            <PeriodCard
              key={period.id}
              period={period}
              canDirectLock={canDirectLock}
              canRequestLock={canRequestLock}
              submitting={submitting}
              onLockPeriod={onLockPeriod}
              onRequestLock={onRequestLock}
            />
          ))
        )}
      </div>
    </div>
  );
}
