"use client";

import type { Pph21Mode, PayrollRunType, ThrPreviewResponseDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSwitchField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import { fetchThrPreview } from "@/lib/workspace/workspaceClient";
import { pluralize } from "./payrollUtils";

interface PayrollRunModalProps {
  open: boolean;
  activeStaffCount: number;
  branchId?: string;
  isTa: boolean;
  isBmFallback: boolean;
  submitting: boolean;
  onClose: () => void;
  onGenerate: (payload: {
    branch_id?: string;
    period_year_month: string;
    run_type: PayrollRunType;
    thr_holiday_date?: string;
    include_owner?: boolean;
    default_pph21_mode: Pph21Mode;
    auto_calculate_bpjs: boolean;
    auto_deduct_shortage_claims: boolean;
    auto_cap_shortage: boolean;
    notes?: string;
  }) => Promise<boolean>;
}

const RUN_TYPE_OPTIONS: ReadonlyArray<{ value: PayrollRunType; label: string }> = [
  { value: "MONTHLY", label: "Monthly Salary" },
  { value: "THR", label: "THR Keagamaan" },
];

const PPH21_OPTIONS: ReadonlyArray<{ value: Pph21Mode; label: string }> = [
  { value: "GROSS", label: "GROSS" },
  { value: "NETT", label: "NETT" },
  { value: "GROSS_UP", label: "GROSS UP" },
];

export function PayrollRunModal(props: PayrollRunModalProps) {
  return <PayrollRunModalContent key={props.open ? "open" : "closed"} {...props} />;
}

function PayrollRunModalContent({
  open,
  activeStaffCount,
  branchId,
  isTa,
  isBmFallback,
  submitting,
  onClose,
  onGenerate,
}: PayrollRunModalProps) {
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [runType, setRunType] = useState<PayrollRunType>("MONTHLY");
  const [thrHolidayDate, setThrHolidayDate] = useState(() => `${new Date().toISOString().slice(0, 7)}-28`);
  const [pph21Mode, setPph21Mode] = useState<Pph21Mode>("GROSS");
  const [autoBpjs, setAutoBpjs] = useState(true);
  const [autoShortage, setAutoShortage] = useState(true);
  const [includeOwner, setIncludeOwner] = useState(!isBmFallback);
  const [notes, setNotes] = useState("");
  const [thrResult, setThrResult] = useState<{
    key: string;
    data: ThrPreviewResponseDto | null;
  } | null>(null);

  const isDecember = periodYm.endsWith("-12");
  const thrRequestKey =
    open && runType === "THR" && periodYm && thrHolidayDate
      ? `${branchId ?? ""}|${periodYm}|${thrHolidayDate}|${pph21Mode}|${isBmFallback ? "0" : includeOwner ? "1" : "0"}`
      : null;
  const thrLoading = thrRequestKey !== null && thrResult?.key !== thrRequestKey;
  const thrPreview = thrRequestKey !== null && thrResult?.key === thrRequestKey ? thrResult.data : null;

  useEffect(() => {
    if (thrRequestKey === null) {
      return;
    }
    let cancelled = false;
    void fetchThrPreview({
      branch_id: branchId,
      period_year_month: periodYm,
      thr_holiday_date: thrHolidayDate,
      pph21_mode: pph21Mode,
      include_owner: isBmFallback ? false : includeOwner,
    }).then((res) => {
      if (cancelled) return;
      setThrResult({
        key: thrRequestKey,
        data: res.ok && res.data ? res.data : null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [thrRequestKey, branchId, periodYm, thrHolidayDate, pph21Mode, includeOwner, isBmFallback]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = await onGenerate({
      ...(branchId ? { branch_id: branchId } : {}),
      period_year_month: periodYm,
      run_type: runType,
      ...(runType === "THR" ? { thr_holiday_date: thrHolidayDate } : {}),
      include_owner: isBmFallback ? false : includeOwner,
      default_pph21_mode: pph21Mode,
      auto_calculate_bpjs: runType === "THR" ? false : autoBpjs,
      auto_deduct_shortage_claims: runType === "THR" ? false : autoShortage,
      auto_cap_shortage: true,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    if (ok) {
      setNotes("");
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="payroll-run-modal-title"
      title={runType === "THR" ? "New THR Payroll Run" : "New Payroll Run"}
      titleBadge={
        <ErpStatusBadge tone="surface" mono={false}>
          {pluralize(activeStaffCount, "active staff")}
        </ErpStatusBadge>
      }
      subtitle={
        runType === "THR"
          ? "Pro-rata THR (Permenaker 6/2016) with combined-month PMK 168/2023 PPh 21 TER."
          : "Auto-split payroll with PPh 21 TER (PMK 168/2023), tenant BPJS caps, and SoD."
      }
      panelClassName="w-full max-w-3xl"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!periodYm || (runType === "THR" && !thrHolidayDate)}
      submitVariant="cta"
      submitIcon={<Plus className="size-3.5" aria-hidden />}
      submitLabel={
        submitting
          ? "Calculating..."
          : runType === "THR"
            ? "Create THR Payroll Draft"
            : "Create Payroll Draft"
      }
      footerLeading={
        <span>
          {isTa
            ? "Tenant Admins view Regular, Executive, and Owner sub-batches."
            : "Non-admin roles view Regular Staff only; Executive and Owner stay private."}
        </span>
      }
    >
      <div className="space-y-6 p-5 sm:p-7">
        {isBmFallback ? (
          <ErpCallout tone="caution" className="p-3.5">
            Branch Manager fallback mode is active (no HR or Accountant in this branch). This draft
            covers regular non-manager staff only; Executive and Owner compensation stays isolated.
          </ErpCallout>
        ) : null}

        {isDecember ? (
          <ErpCallout tone="accent" className="p-3.5">
            December Year-End Period detected: PPh 21 automatically runs Pasal 17 annual
            reconciliation (annual gross minus biaya jabatan 5% max Rp 6 jt, employee JHT/JP, and
            PTKP, minus Jan–Nov withheld TER).
          </ErpCallout>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p id="payroll-run-type-label" className="text-xs font-medium text-ink">
              Payroll Run Type
            </p>
            <ErpSegmentedControl
              ariaLabelledBy="payroll-run-type-label"
              options={RUN_TYPE_OPTIONS}
              value={runType}
              onChange={(val) => {
                setRunType(val);
                if (val === "THR" && !thrHolidayDate.startsWith(periodYm)) {
                  setThrHolidayDate(`${periodYm}-28`);
                }
              }}
              disabled={submitting}
            />
          </div>

          <ErpFormField htmlFor="payroll-period" label="Payroll Period (YYYY-MM)" required>
            <ErpInput
              id="payroll-period"
              type="month"
              required
              mono
              value={periodYm}
              onChange={(e) => {
                setPeriodYm(e.target.value);
                if (runType === "THR" && e.target.value) {
                  setThrHolidayDate(`${e.target.value}-28`);
                }
              }}
            />
          </ErpFormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p id="payroll-pph21-label" className="text-xs font-medium text-ink">
              PPh 21 TER Method
            </p>
            <ErpSegmentedControl
              ariaLabelledBy="payroll-pph21-label"
              options={PPH21_OPTIONS}
              value={pph21Mode}
              onChange={setPph21Mode}
              disabled={submitting}
            />
          </div>

          {runType === "THR" ? (
            <ErpFormField
              htmlFor="thr-holiday-date"
              label="Religious Holiday Reference Date"
              required
              hint="Used to calculate completed service months against employee join date."
            >
              <ErpInput
                id="thr-holiday-date"
                type="date"
                required
                mono
                value={thrHolidayDate}
                onChange={(e) => setThrHolidayDate(e.target.value)}
              />
            </ErpFormField>
          ) : null}
        </div>

        {runType === "THR" ? (
          <section className="space-y-3 border-t border-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">
                THR Eligibility &amp; PPh 21 TER Preview
              </h3>
              {thrPreview ? (
                <div className="flex flex-wrap gap-2 text-[11px] font-mono text-muted">
                  <span>
                    Eligible: {thrPreview.summary.eligible_employees}/
                    {thrPreview.summary.total_employees}
                  </span>
                  <span>·</span>
                  <span className="text-ink">
                    THR: {formatIdr(thrPreview.summary.total_thr_amount)}
                  </span>
                  <span>·</span>
                  <span>PPh 21: {formatIdr(thrPreview.summary.total_estimated_pph21)}</span>
                </div>
              ) : null}
            </div>

            {thrLoading ? (
              <p className="text-xs text-muted">Calculating THR pro-rata and combined PPh 21 TER...</p>
            ) : thrPreview && thrPreview.items.length > 0 ? (
              <ErpTableShell
                className="max-h-56 overflow-y-auto rounded-[var(--erp-r-tile)] border border-line"
                minWidthClassName="min-w-[38rem]"
                head={
                  <tr>
                    <th className="px-3 py-2">Employee</th>
                    <th className="px-3 py-2">Tenure</th>
                    <th className="px-3 py-2 text-right">Fixed Wage</th>
                    <th className="px-3 py-2 text-right">THR Gross</th>
                    <th className="px-3 py-2 text-right">PPh 21 TER</th>
                    <th className="px-3 py-2 text-right">Est. Net THR</th>
                  </tr>
                }
              >
                {thrPreview.items.map((item) => (
                  <tr key={item.employee_id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink">{item.employee_name}</p>
                      <p className="font-mono text-[10.5px] text-muted">
                        {item.employee_code} · Join {item.joined_at ?? "—"}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <span className="font-mono">{item.service_months} mo</span>
                      <span className="block text-[10.5px] text-muted">
                        {item.eligibility === "FULL"
                          ? "Full 100%"
                          : item.eligibility === "PRO_RATA"
                            ? `${item.service_months}/12 pro-rata`
                            : "< 1 mo (Rp 0)"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-muted">
                      {item.redacted ? "Redacted" : formatIdr(item.fixed_wage_basis ?? 0)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-ink">
                      {item.redacted ? "Redacted" : formatIdr(item.thr_amount ?? 0)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-ink">
                      {item.redacted ? (
                        "Redacted"
                      ) : (
                        <>
                          <span>{formatIdr(item.estimated_pph21 ?? 0)}</span>
                          {item.pph21_ter_category ? (
                            <span className="block text-[10.5px] text-muted">
                              TER {item.pph21_ter_category} · {item.pph21_ter_rate_percent ?? 0}%
                            </span>
                          ) : null}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-positive">
                      {item.redacted ? "Redacted" : formatIdr(item.estimated_net_thr ?? 0)}
                    </td>
                  </tr>
                ))}
              </ErpTableShell>
            ) : (
              <p className="text-xs text-muted">No active employees found for THR preview.</p>
            )}
          </section>
        ) : null}

        <section className="space-y-4 border-t border-line pt-5">
          <h3 className="text-xs font-semibold text-ink">Calculation &amp; Scope Rules</h3>

          <div className="divide-y divide-line">
            {runType === "MONTHLY" ? (
              <>
                <ErpSwitchField
                  id="payroll-auto-bpjs"
                  label="Auto-calculate BPJS Kesehatan & Ketenagakerjaan"
                  description="Uses tenant statutory wage caps (Kesehatan Rp 12M, JP cap) and JKK risk class."
                  checked={autoBpjs}
                  onCheckedChange={setAutoBpjs}
                  disabled={submitting}
                  className="pb-4"
                />

                <ErpSwitchField
                  id="payroll-auto-shortage"
                  label="Auto-deduct employee shortage claims"
                  description="Applies PP 36/2021 deduction cap (≤ 50% of gross salary) and carries forward remaining balances."
                  checked={autoShortage}
                  onCheckedChange={setAutoShortage}
                  disabled={submitting}
                  className="py-4"
                />
              </>
            ) : null}

            {!isBmFallback ? (
              <ErpSwitchField
                id="payroll-include-owner"
                label="Include Owner / Director sub-batch"
                description="Generates the isolated OWNER_PAYROLL sub-batch alongside Regular and Executive runs."
                checked={includeOwner}
                onCheckedChange={setIncludeOwner}
                disabled={submitting}
                className={runType === "MONTHLY" ? "pt-4" : ""}
              />
            ) : null}
          </div>
        </section>

        <section className="border-t border-line pt-5">
          <ErpFormField htmlFor="payroll-run-notes" label="Run Notes (Optional)">
            <ErpInput
              id="payroll-run-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                runType === "THR"
                  ? "e.g., THR Idul Fitri 2026"
                  : "e.g., Regular salary and December reconciliation"
              }
            />
          </ErpFormField>
        </section>
      </div>
    </ErpSheetModal>
  );
}
