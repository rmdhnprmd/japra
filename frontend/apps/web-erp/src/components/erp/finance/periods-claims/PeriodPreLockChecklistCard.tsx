"use client";

import type { PeriodPreLockGuardItemDto } from "@japra/api-contract";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

interface PeriodPreLockChecklistCardProps {
  guards: PeriodPreLockGuardItemDto[];
}

/**
 * Displays live 0-override Pre-Lock Guard readiness (open shifts, unsynced POS devices, pending anomalies).
 */
export function PeriodPreLockChecklistCard({ guards }: PeriodPreLockChecklistCardProps) {
  const passedCount = guards.filter((g) => g.passed).length;

  return (
    <ErpFormSectionCard
      icon={ShieldAlert}
      title={`0-Override Pre-Lock Guard Checklist (${passedCount}/${guards.length} clear)`}
      description="All 3 branch operational guards must pass before locking or re-locking an accounting period."
      headerBorder={false}
    >
      <div className="mt-3 space-y-2.5">
        {guards.map((g) => (
          <div
            key={g.key}
            className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line/80 bg-bg/60 px-4 py-3 text-xs"
          >
            <div className="flex items-start gap-2.5">
              {g.passed ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden />
              ) : (
                <XCircle className="mt-0.5 size-4 shrink-0 text-danger-ink" aria-hidden />
              )}
              <div>
                <p className="font-semibold text-ink">{g.label}</p>
                <p className="mt-0.5 text-muted">{g.detail}</p>
              </div>
            </div>
            <ErpStatusBadge tone={g.passed ? "mint" : "danger"} mono={false}>
              {g.passed ? "Clear" : `${g.count} blocking`}
            </ErpStatusBadge>
          </div>
        ))}
      </div>
    </ErpFormSectionCard>
  );
}
