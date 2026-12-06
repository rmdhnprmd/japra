"use client";

import type {
  AssetApprovalDecision,
  AssetDepreciationPreviewResponse,
  AssetDepreciationRunRecord,
} from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, Play } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import { DepreciationRunsTable } from "./DepreciationRunsTable";

interface AssetDepreciationTabProps {
  period: string;
  preview: AssetDepreciationPreviewResponse | null;
  runs: AssetDepreciationRunRecord[];
  branchId?: string;
  canManage: boolean;
  canVerifyDep: boolean;
  isTrialTa: boolean;
  canApproveTier2: boolean;
  submitting: boolean;
  onPeriodChange: (period: string) => void;
  onCreateRun: (period: string, verifyImmediately: boolean, branchId?: string) => void;
  onVerifyRun: (run: AssetDepreciationRunRecord) => void;
  onEscalateRun: (run: AssetDepreciationRunRecord) => void;
  onDecideRun: (run: AssetDepreciationRunRecord, decision: AssetApprovalDecision) => void;
}

export function AssetDepreciationTab({
  period,
  preview,
  runs,
  branchId,
  canManage,
  canVerifyDep,
  isTrialTa,
  canApproveTier2,
  submitting,
  onPeriodChange,
  onCreateRun,
  onVerifyRun,
  onEscalateRun,
  onDecideRun,
}: AssetDepreciationTabProps) {
  const hasAccountant = preview?.branch_has_accountant ?? true;
  const canDirectPost = (canVerifyDep && hasAccountant) || isTrialTa;
  const periodBlocked = Boolean(preview?.existing_run_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-line bg-bg p-4">
        <div className="flex flex-wrap items-end gap-3">
          <ErpFormField
            htmlFor="dep-period"
            label="Period (YYYY-MM)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="dep-period"
              type="month"
              noMargin
              sizeVariant="compact"
              value={period}
              onChange={(e) => onPeriodChange(e.target.value)}
              className="mt-1 w-44 font-mono"
            />
          </ErpFormField>
          <div className="text-xs">
            <p className="text-muted">
              Eligible Assets: <strong className="text-ink">{preview?.asset_count ?? 0}</strong> · Total Monthly Charge:{" "}
              <strong className="font-mono text-accent">{formatIdr(preview?.total_depreciation_amount ?? 0)}</strong>
            </p>
            {preview?.existing_run_status ? (
              <p className="mt-0.5 text-[11px] text-warning-ink">
                Period {period} already has run status: <strong>{preview.existing_run_status}</strong> (double-depreciation prevented).
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(canManage || canVerifyDep) && !periodBlocked && (preview?.asset_count ?? 0) > 0 ? (
            <ErpButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => onCreateRun(period, false, branchId)}>
              <Play className="size-3.5" aria-hidden /> Create Draft Run
            </ErpButton>
          ) : null}
          {canDirectPost && !periodBlocked && (preview?.asset_count ?? 0) > 0 ? (
            <ErpButton type="button" variant="primary" size="sm" disabled={submitting} onClick={() => onCreateRun(period, true, branchId)}>
              <CheckCircle2 className="size-3.5" aria-hidden /> Verify &amp; Post Journal (6301/1502)
            </ErpButton>
          ) : null}
        </div>
      </div>

      {!hasAccountant && !isTrialTa ? (
        <ErpCallout tone="warning" size="md" icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}>
          Branch has <strong>0 active Accountants</strong> (`SOD_NO_INDEPENDENT_CHECKER`). Create a Draft Run and escalate it to Tenant Admin for verification &amp; GL posting.
        </ErpCallout>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">Straight-Line Preview ({period})</h3>
        <ErpTableShell
          minWidthClassName="min-w-[760px]"
          head={
            <tr>
              <th className="px-4 py-2.5">Asset</th>
              <th className="px-4 py-2.5 text-right">Cost / Salvage</th>
              <th className="px-4 py-2.5 text-right">Life</th>
              <th className="px-4 py-2.5 text-right">Opening Acc. Dep.</th>
              <th className="px-4 py-2.5 text-right">Monthly Charge</th>
              <th className="px-4 py-2.5 text-right">Closing NBV</th>
            </tr>
          }
        >
          {!preview || preview.lines.length === 0 ? (
            <ErpTableEmptyRow colSpan={6} message="No unposted depreciable assets remaining for this period." />
          ) : (
            preview.lines.map((line) => (
              <tr key={line.asset_id} className="hover:bg-bg/70">
                <td className="px-4 py-3">
                  <span className="font-mono font-semibold text-accent">{line.asset_code}</span> · {line.asset_name}
                </td>
                <td className="px-4 py-3 text-right font-mono">
                  {formatIdr(line.acquisition_cost)} <span className="text-muted">/ {formatIdr(line.salvage_value)}</span>
                </td>
                <td className="px-4 py-3 text-right">{line.useful_life_months}m</td>
                <td className="px-4 py-3 text-right font-mono text-muted">{formatIdr(line.opening_accumulated_depreciation)}</td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-accent">{formatIdr(line.depreciation_amount)}</td>
                <td className="px-4 py-3 text-right font-mono text-ink">{formatIdr(line.closing_net_book_value)}</td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </div>

      <DepreciationRunsTable
        runs={runs}
        hasAccountant={hasAccountant}
        canDirectPost={canDirectPost}
        canManage={canManage}
        canApproveTier2={canApproveTier2}
        submitting={submitting}
        onVerifyRun={onVerifyRun}
        onEscalateRun={onEscalateRun}
        onDecideRun={onDecideRun}
      />
    </div>
  );
}
