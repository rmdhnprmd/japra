"use client";

import type {
  PosDeviceDto,
  PosOpnameReviewDto,
  PosQuarantinedBatchDto,
  PosQuarantineDecision,
} from "@japra/api-contract";
import { PosBackupImportForm } from "@/components/erp/pos/sync-audit/PosBackupImportForm";
import { PosOpnameConflictList } from "@/components/erp/pos/sync-audit/PosOpnameConflictList";
import { PosQuarantineBatchList } from "@/components/erp/pos/sync-audit/PosQuarantineBatchList";

interface PosQuarantineAndOpnamePanelProps {
  devices: PosDeviceDto[];
  batches: PosQuarantinedBatchDto[];
  opnameReviews: PosOpnameReviewDto[];
  canImportBackup: boolean;
  canReconcileQuarantine: boolean;
  canReconcileOpname: boolean;
  submitting: boolean;
  onImportBackup: (payload: { device_id: string; backup_content: string; notes?: string }) => Promise<boolean>;
  onReconcileQuarantine: (
    batchId: string,
    payload: { decision: PosQuarantineDecision; notes?: string },
  ) => Promise<boolean>;
  onResolveOpnameReview: (
    reviewId: string,
    payload: { decision: "ACCEPTED_NET_ZERO" | "ADJUSTMENT_POSTED"; notes?: string },
  ) => Promise<boolean>;
}

export function PosQuarantineAndOpnamePanel({
  devices,
  batches,
  opnameReviews,
  canImportBackup,
  canReconcileQuarantine,
  canReconcileOpname,
  submitting,
  onImportBackup,
  onReconcileQuarantine,
  onResolveOpnameReview,
}: PosQuarantineAndOpnamePanelProps) {
  return (
    <div className="space-y-6">
      {canImportBackup ? (
        <PosBackupImportForm
          devices={devices}
          submitting={submitting}
          onImportBackup={onImportBackup}
        />
      ) : null}

      <PosQuarantineBatchList
        batches={batches}
        canReconcileQuarantine={canReconcileQuarantine}
        submitting={submitting}
        onReconcileQuarantine={onReconcileQuarantine}
      />

      <PosOpnameConflictList
        opnameReviews={opnameReviews}
        canReconcileOpname={canReconcileOpname}
        submitting={submitting}
        onResolveOpnameReview={onResolveOpnameReview}
      />
    </div>
  );
}