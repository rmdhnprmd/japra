"use client";

import type { AssetApprovalDecision, AssetDepreciationRunRecord } from "@japra/api-contract";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";
import { RUN_STATUS_META } from "./assetStatusMeta";

interface DepreciationRunsTableProps {
  runs: AssetDepreciationRunRecord[];
  hasAccountant: boolean;
  canDirectPost: boolean;
  canManage: boolean;
  canApproveTier2: boolean;
  submitting: boolean;
  onVerifyRun: (run: AssetDepreciationRunRecord) => void;
  onEscalateRun: (run: AssetDepreciationRunRecord) => void;
  onDecideRun: (run: AssetDepreciationRunRecord, decision: AssetApprovalDecision) => void;
}

export function DepreciationRunsTable({
  runs,
  hasAccountant,
  canDirectPost,
  canManage,
  canApproveTier2,
  submitting,
  onVerifyRun,
  onEscalateRun,
  onDecideRun,
}: DepreciationRunsTableProps) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">Depreciation Runs &amp; Journal History</h3>
      <ErpTableShell
        minWidthClassName="min-w-[780px]"
        head={
          <tr>
            <th className="px-4 py-2.5">Run #</th>
            <th className="px-4 py-2.5">Period</th>
            <th className="px-4 py-2.5">Posting Date</th>
            <th className="px-4 py-2.5 text-right">Assets</th>
            <th className="px-4 py-2.5 text-right">Total Amount</th>
            <th className="px-4 py-2.5">Status / Journal</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        }
      >
        {runs.length === 0 ? (
          <ErpTableEmptyRow colSpan={7} message="No depreciation runs recorded yet." />
        ) : (
          runs.map((run) => {
            const meta = RUN_STATUS_META[run.status];
            return (
              <tr key={run.id} className="hover:bg-bg/70">
                <td className="px-4 py-3 font-mono font-semibold text-ink">{run.run_number}</td>
                <td className="px-4 py-3 font-mono text-ink">{run.period_year_month}</td>
                <td className="px-4 py-3 text-muted">{formatDateId(run.posting_date)}</td>
                <td className="px-4 py-3 text-right">{run.asset_count}</td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(run.total_depreciation_amount)}
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={meta.tone}>{meta.label}</ErpStatusBadge>
                  {run.approval_sla ? (
                    <div className="mt-1">
                      <ErpSlaBadge sla={run.approval_sla} showDueDate />
                    </div>
                  ) : null}
                  {run.journal_number ? <p className="mt-1 font-mono text-[10px] text-muted">{run.journal_number}</p> : null}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {run.status === "DRAFT" && canDirectPost ? (
                      <ErpButton type="button" size="sm" variant="primary" disabled={submitting} onClick={() => onVerifyRun(run)}>
                        Verify &amp; Post
                      </ErpButton>
                    ) : null}
                    {run.status === "DRAFT" && !hasAccountant && canManage ? (
                      <ErpButton type="button" size="sm" variant="warning" disabled={submitting} onClick={() => onEscalateRun(run)}>
                        Escalate TA
                      </ErpButton>
                    ) : null}
                    {run.status === "PENDING_APPROVAL" && canApproveTier2 ? (
                      <>
                        <ErpButton type="button" size="sm" variant="positive" disabled={submitting} onClick={() => onDecideRun(run, "APPROVE")}>
                          Approve &amp; Post
                        </ErpButton>
                        <ErpButton type="button" size="sm" variant="danger" disabled={submitting} onClick={() => onDecideRun(run, "REJECT")}>
                          Reject
                        </ErpButton>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </div>
  );
}
