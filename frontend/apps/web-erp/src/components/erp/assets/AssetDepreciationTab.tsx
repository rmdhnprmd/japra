"use client";

import type {
  AssetApprovalDecision,
  AssetDepreciationPreviewResponse,
  AssetDepreciationRunRecord,
  AssetFiscalReconciliationResponse,
  FixedAssetRecord,
} from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, Download, Play } from "lucide-react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { DepreciationRunsTable } from "./DepreciationRunsTable";

interface AssetDepreciationTabProps {
  period: string;
  preview: AssetDepreciationPreviewResponse | null;
  runs: AssetDepreciationRunRecord[];
  assets: FixedAssetRecord[];
  fiscalYear: number;
  fiscalRecon: AssetFiscalReconciliationResponse | null;
  unitsByAsset: Record<string, number>;
  branchId?: string;
  canManage: boolean;
  canVerifyDep: boolean;
  isTrialTa: boolean;
  canApproveTier2: boolean;
  submitting: boolean;
  onPeriodChange: (period: string) => void;
  onFiscalYearChange: (year: number) => void;
  onUnitsChange: (assetId: string, units: number) => void;
  onExportFiscalCsv: () => void;
  onCreateRun: (period: string, verifyImmediately: boolean, branchId?: string, unitsByAsset?: Record<string, number>) => void;
  onVerifyRun: (run: AssetDepreciationRunRecord) => void;
  onEscalateRun: (run: AssetDepreciationRunRecord) => void;
  onDecideRun: (run: AssetDepreciationRunRecord, decision: AssetApprovalDecision) => void;
}

export function AssetDepreciationTab({
  period,
  preview,
  runs,
  assets,
  fiscalYear,
  fiscalRecon,
  unitsByAsset,
  branchId,
  canManage,
  canVerifyDep,
  isTrialTa,
  canApproveTier2,
  submitting,
  onPeriodChange,
  onFiscalYearChange,
  onUnitsChange,
  onExportFiscalCsv,
  onCreateRun,
  onVerifyRun,
  onEscalateRun,
  onDecideRun,
}: AssetDepreciationTabProps) {
  const hasAccountant = preview?.branch_has_accountant ?? true;
  const canDirectPost = (canVerifyDep && hasAccountant) || isTrialTa;
  const periodBlocked = Boolean(preview?.existing_run_id);
  const uopAssets = assets.filter(
    (a) =>
      a.depreciation_method === "UNITS_OF_PRODUCTION" &&
      ["IN_SERVICE", "MAINTENANCE_SCHEDULED", "DEPRECIATED"].includes(a.status),
  );
  const hasUnitsInput = Object.values(unitsByAsset).some((u) => u > 0);
  const canCreate = !periodBlocked && ((preview?.asset_count ?? 0) > 0 || hasUnitsInput);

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
          {(canManage || canVerifyDep) && canCreate ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => onCreateRun(period, false, branchId, unitsByAsset)}
            >
              <Play className="size-3.5" aria-hidden /> Create Draft Run
            </ErpButton>
          ) : null}
          {canDirectPost && canCreate ? (
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              disabled={submitting}
              onClick={() => onCreateRun(period, true, branchId, unitsByAsset)}
            >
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

      {uopAssets.length > 0 && !periodBlocked ? (
        <div className="space-y-2 rounded-2xl border border-line bg-bg p-4">
          <h3 className="text-sm font-semibold text-ink">Units-of-Production Input ({period})</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {uopAssets.map((a) => (
              <ErpFormField
                key={a.id}
                label={`${a.asset_code} · ${a.name}`}
                size="compact"
                labelTone="muted"
              >
                <ErpInput
                  type="number"
                  min="0"
                  step="1"
                  sizeVariant="compact"
                  value={String(unitsByAsset[a.id] ?? "")}
                  onChange={(e) => onUnitsChange(a.id, Math.max(0, Number(e.target.value) || 0))}
                  placeholder={`Units (Total cap ${(a.total_units ?? 0).toLocaleString("id-ID")})`}
                />
              </ErpFormField>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">Commercial Depreciation Preview ({period})</h3>
        <ErpTableShell
          minWidthClassName="min-w-[760px]"
          head={
            <tr>
              <th className="px-4 py-2.5">Asset</th>
              <th className="px-4 py-2.5">Method</th>
              <th className="px-4 py-2.5 text-right">Cost / Salvage</th>
              <th className="px-4 py-2.5 text-right">Life</th>
              <th className="px-4 py-2.5 text-right">Opening Acc. Dep.</th>
              <th className="px-4 py-2.5 text-right">Monthly Charge</th>
              <th className="px-4 py-2.5 text-right">Closing NBV</th>
            </tr>
          }
        >
          {!preview || preview.lines.length === 0 ? (
            <ErpTableEmptyRow colSpan={7} message="No unposted depreciable assets remaining for this period." />
          ) : (
            preview.lines.map((line) => (
              <tr key={line.asset_id} className="hover:bg-bg/70">
                <td className="px-4 py-3">
                  <span className="font-mono font-semibold text-accent">{line.asset_code}</span> · {line.asset_name}
                </td>
                <td className="px-4 py-3 text-xs text-muted">
                  {formatEnumLabel(line.depreciation_method ?? "STRAIGHT_LINE")}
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

      <div className="space-y-3 rounded-2xl border border-line bg-bg p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Rekonsiliasi Penyusutan Fiskal vs Komersial (UU PPh Pasal 11 — SPT Badan)
            </h3>
            <p className="text-xs text-muted">
              Selisih beban penyusutan PSAK 16 terhadap penyusutan fiskal untuk lampiran koreksi fiskal SPT Tahunan.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <ErpFormField label="Tahun Pajak" size="compact" labelTone="muted">
              <ErpInput
                type="number"
                min="2000"
                max="2100"
                sizeVariant="compact"
                className="w-28 font-mono"
                value={String(fiscalYear)}
                onChange={(e) => onFiscalYearChange(Math.max(2000, Number(e.target.value) || new Date().getFullYear()))}
              />
            </ErpFormField>
            <ErpButton type="button" variant="secondary" size="sm" onClick={onExportFiscalCsv}>
              <Download className="size-3.5" aria-hidden /> Export CSV SPT Badan
            </ErpButton>
          </div>
        </div>
        {fiscalRecon ? (
          <div className="grid gap-2 sm:grid-cols-4 text-xs">
            <div className="rounded-xl border border-line bg-surface-2/50 p-2.5">
              <p className="text-[11px] text-muted">Total Komersial</p>
              <p className="font-mono font-semibold text-ink">{formatIdr(fiscalRecon.summary.total_commercial_depreciation)}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 p-2.5">
              <p className="text-[11px] text-muted">Total Fiskal (PPh 11)</p>
              <p className="font-mono font-semibold text-accent">{formatIdr(fiscalRecon.summary.total_fiscal_depreciation)}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 p-2.5">
              <p className="text-[11px] text-muted">Koreksi Positif / Negatif</p>
              <p className="font-mono font-semibold text-ink">
                +{formatIdr(fiscalRecon.summary.total_positive_correction)} / −{formatIdr(fiscalRecon.summary.total_negative_correction)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-2/50 p-2.5">
              <p className="text-[11px] text-muted">Net Koreksi Fiskal</p>
              <p className={`font-mono font-semibold ${fiscalRecon.summary.net_fiscal_correction >= 0 ? "text-warning-ink" : "text-positive-ink"}`}>
                {fiscalRecon.summary.net_fiscal_correction >= 0 ? "+" : ""}
                {formatIdr(fiscalRecon.summary.net_fiscal_correction)}
              </p>
            </div>
          </div>
        ) : null}
        <ErpTableShell
          minWidthClassName="min-w-[760px]"
          head={
            <tr>
              <th className="px-4 py-2.5">Asset</th>
              <th className="px-4 py-2.5">Kelompok Fiskal</th>
              <th className="px-4 py-2.5 text-right">Komersial ({fiscalYear})</th>
              <th className="px-4 py-2.5 text-right">Fiskal ({fiscalYear})</th>
              <th className="px-4 py-2.5 text-right">Koreksi Fiskal</th>
              <th className="px-4 py-2.5 text-right">NBV Fiskal Akhir</th>
            </tr>
          }
        >
          {!fiscalRecon || fiscalRecon.items.length === 0 ? (
            <ErpTableEmptyRow colSpan={6} message={`Belum ada aset dengan klasifikasi fiskal untuk tahun pajak ${fiscalYear}.`} />
          ) : (
            fiscalRecon.items.map((item) => (
              <tr key={item.asset_id} className="hover:bg-bg/70">
                <td className="px-4 py-2.5 text-xs">
                  <span className="font-mono font-semibold text-accent">{item.asset_code}</span> · {item.asset_name}
                </td>
                <td className="px-4 py-2.5 text-xs text-muted">
                  {item.fiscal_group} · {formatEnumLabel(item.fiscal_depreciation_method ?? "")}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs">{formatIdr(item.commercial_depreciation_amount)}</td>
                <td className="px-4 py-2.5 text-right font-mono text-xs text-accent">{formatIdr(item.fiscal_depreciation_amount)}</td>
                <td className="px-4 py-2.5 text-right font-mono text-xs">
                  <span className={item.correction_type === "POSITIVE" ? "text-warning-ink" : item.correction_type === "NEGATIVE" ? "text-positive-ink" : "text-muted"}>
                    {item.fiscal_correction_amount > 0 ? "+" : ""}
                    {formatIdr(item.fiscal_correction_amount)} ({item.correction_type})
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-xs text-muted">{formatIdr(item.closing_fiscal_nbv)}</td>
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
