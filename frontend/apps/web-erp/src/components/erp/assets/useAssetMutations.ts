"use client";

import type {
  AssetApprovalDecision,
  AssetDepreciationRunRecord,
  AssetDisposalRecord,
  AssetMaintenanceScheduleRecord,
  AssetMaintenanceTicketRecord,
  FixedAssetRecord,
} from "@japra/api-contract";
import { useCallback } from "react";
import type { ApiResponse } from "@/lib/apiClient";
import {
  activateFixedAsset,
  cancelMaintenanceTicket,
  decideMaintenanceTicket,
  submitMaintenanceTicket,
  updateAssetSchedule,
} from "@/lib/workspace/client/assetsClient";
import {
  createDepreciationRun,
  decideAssetDisposal,
  decideDepreciationRun,
  escalateDepreciationRun,
  submitAssetDisposal,
  verifyDepreciationRun,
  verifyDisposalBookValue,
} from "@/lib/workspace/client/assetsLifecycleClient";

type RunActionFn = <T>(action: () => Promise<ApiResponse<T>>, okMsg: string) => Promise<boolean>;

export function useAssetMutations(runAction: RunActionFn, branchParam?: string) {
  const activateAsset = useCallback(
    (asset: FixedAssetRecord) =>
      runAction(() => activateFixedAsset(asset.id, {}), `Asset ${asset.asset_code} is now IN_SERVICE.`),
    [runAction],
  );

  const toggleScheduleStatus = useCallback(
    (schedule: AssetMaintenanceScheduleRecord) => {
      const nextStatus = schedule.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      return runAction(
        () => updateAssetSchedule(schedule.id, { status: nextStatus }),
        `Schedule ${schedule.schedule_code} set to ${nextStatus}.`,
      );
    },
    [runAction],
  );

  const submitTicket = useCallback(
    (ticket: AssetMaintenanceTicketRecord) =>
      runAction(
        () => submitMaintenanceTicket(ticket.id, { estimated_cost: ticket.estimated_cost }),
        `Maintenance ticket ${ticket.ticket_number} submitted for approval.`,
      ),
    [runAction],
  );

  const decideTicket = useCallback(
    (ticket: AssetMaintenanceTicketRecord, decision: AssetApprovalDecision) =>
      runAction(
        () => decideMaintenanceTicket(ticket.id, { decision }),
        `Maintenance ticket ${ticket.ticket_number}: ${decision} recorded.`,
      ),
    [runAction],
  );

  const cancelTicket = useCallback(
    (ticket: AssetMaintenanceTicketRecord) =>
      runAction(() => cancelMaintenanceTicket(ticket.id), `Ticket ${ticket.ticket_number} cancelled.`),
    [runAction],
  );

  const createDepRun = useCallback(
    (
      periodYearMonth: string,
      verifyImmediately: boolean,
      branchId?: string,
      unitsByAsset?: Record<string, number>,
    ) =>
      runAction(
        () =>
          createDepreciationRun({
            branch_id: branchId || branchParam || undefined,
            period_year_month: periodYearMonth,
            verify_immediately: verifyImmediately,
            units_by_asset: unitsByAsset,
          }),
        verifyImmediately
          ? `Monthly depreciation ${periodYearMonth} verified & posted.`
          : `Depreciation draft created for ${periodYearMonth}.`,
      ),
    [branchParam, runAction],
  );

  const verifyDepRun = useCallback(
    (run: AssetDepreciationRunRecord) =>
      runAction(
        () => verifyDepreciationRun(run.id),
        `Depreciation ${run.run_number} (${run.period_year_month}) verified & posted to GL.`,
      ),
    [runAction],
  );

  const escalateDepRun = useCallback(
    (run: AssetDepreciationRunRecord) =>
      runAction(
        () => escalateDepreciationRun(run.id),
        `Depreciation ${run.run_number} escalated to Tenant Admin (0-Accountant guard).`,
      ),
    [runAction],
  );

  const decideDepRun = useCallback(
    (run: AssetDepreciationRunRecord, decision: AssetApprovalDecision) =>
      runAction(
        () => decideDepreciationRun(run.id, { decision }),
        `Depreciation ${run.run_number}: ${decision} recorded.`,
      ),
    [runAction],
  );

  const verifyDisposal = useCallback(
    (disposal: AssetDisposalRecord, verificationNotes?: string) =>
      runAction(
        () => verifyDisposalBookValue(disposal.id, { verification_notes: verificationNotes, auto_submit: true }),
        `Book value verified & submitted for ${disposal.disposal_number}.`,
      ),
    [runAction],
  );

  const submitDisposal = useCallback(
    (disposal: AssetDisposalRecord) =>
      runAction(
        () => submitAssetDisposal(disposal.id, {}),
        `Disposal ${disposal.disposal_number} escalated to Tenant Admin.`,
      ),
    [runAction],
  );

  const decideDisposal = useCallback(
    (disposal: AssetDisposalRecord, decision: AssetApprovalDecision) =>
      runAction(
        () => decideAssetDisposal(disposal.id, { decision }),
        `Disposal ${disposal.disposal_number}: ${decision} recorded.`,
      ),
    [runAction],
  );

  return {
    activateAsset,
    toggleScheduleStatus,
    submitTicket,
    decideTicket,
    cancelTicket,
    createDepRun,
    verifyDepRun,
    escalateDepRun,
    decideDepRun,
    verifyDisposal,
    submitDisposal,
    decideDisposal,
  };
}
