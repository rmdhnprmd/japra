"use client";

import type { PosAnomalyAuditDto, PosAnomalyResolution } from "@japra/api-contract";
import { PosAnomalyAuditCard } from "@/components/erp/pos/sync-audit/PosAnomalyAuditCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface PosAnomalyAuditsPanelProps {
  anomalies: PosAnomalyAuditDto[];
  canResolve: boolean;
  submitting: boolean;
  onResolveAnomaly: (
    auditId: string,
    payload: { resolution: PosAnomalyResolution; notes?: string },
  ) => Promise<boolean>;
}

export function PosAnomalyAuditsPanel({
  anomalies,
  canResolve,
  submitting,
  onResolveAnomaly,
}: PosAnomalyAuditsPanelProps) {
  if (anomalies.length === 0) {
    return (
      <ErpStatusBox message="No offline anomalies, duplicate QRIS conflicts, revoked PIN events, or manual clock drifts found." />
    );
  }

  return (
    <div className="space-y-3">
      {anomalies.map((audit) => (
        <PosAnomalyAuditCard
          key={audit.id}
          audit={audit}
          canResolve={canResolve}
          submitting={submitting}
          onResolveAnomaly={onResolveAnomaly}
        />
      ))}
    </div>
  );
}
