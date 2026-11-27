"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import Link from "next/link";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PayrollBatchDetailCardProps {
  batch: PayrollBatchDto;
  canDraft: boolean;
  canVerify: boolean;
  canDisburse: boolean;
  submitting: boolean;
  onSubmitForVerify: (batchId: string) => Promise<void>;
  onVerify: (batchId: string) => Promise<void>;
  onOpenDisburse: (batch: PayrollBatchDto) => void;
  onOpenRetry: (batch: PayrollBatchDto) => void;
}

export function PayrollBatchDetailCard({
  batch,
  canDraft,
  canVerify,
  canDisburse,
  submitting,
  onSubmitForVerify,
  onVerify,
  onOpenDisburse,
  onOpenRetry,
}: PayrollBatchDetailCardProps) {
  const canSubmit = canDraft && (batch.status === "DRAFT" || batch.status === "REJECTED");
  const canDoVerify =
    canVerify &&
    batch.batch_scope === "REGULAR_STAFF" &&
    (batch.status === "DRAFT" || batch.status === "SUBMITTED");
  const canDoDisburse = canDisburse && batch.status === "APPROVED_FOR_DISBURSEMENT";
  const canDoRetry = canDisburse && batch.status === "PARTIALLY_FAILED_DISBURSEMENT";

  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-ink">{batch.batch_number}</span>
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
              {batch.batch_scope}
            </span>
            <span className="rounded-full bg-tint-sky px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
              {batch.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Period {batch.period_year_month} · {batch.branch_name ?? "HO / All"} ·{" "}
            {batch.recipient_count} {batch.recipient_count === 1 ? "recipient" : "recipients"} · Created by:{" "}
            {batch.created_by_name ?? "-"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {canSubmit ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onSubmitForVerify(batch.id)}
              className="rounded-lg bg-ink px-3 py-1.5 font-semibold text-bg disabled:opacity-50"
            >
              Submit Batch
            </button>
          ) : null}
          {canDoVerify ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onVerify(batch.id)}
              className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              Accountant Verify → Approval
            </button>
          ) : null}
          {batch.status === "VERIFIED" || batch.status === "PENDING_APPROVAL" ? (
            <Link
              href="/approvals"
              className="rounded-lg border border-line px-3 py-1.5 font-semibold text-ink hover:border-accent"
            >
              Review in Approval Inbox →
            </Link>
          ) : null}
          {canDoDisburse ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onOpenDisburse(batch)}
              className="rounded-lg bg-positive px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              Disburse Payroll &amp; Post GL
            </button>
          ) : null}
          {canDoRetry ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => onOpenRetry(batch)}
              className="rounded-lg bg-warning px-3 py-1.5 font-semibold text-white disabled:opacity-50"
            >
              Retry Failed Payouts
            </button>
          ) : null}
        </div>
      </div>

      {batch.redacted ? (
        <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-ink">
          Salary amounts and recipient details for the {batch.batch_scope} sub-batch are hidden under HR, Accountant, and Branch Manager privacy controls.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 rounded-xl border border-line bg-surface-2/50 p-3 text-xs sm:grid-cols-5">
            <div>
              <p className="text-muted">Total Gross</p>
              <p className="font-mono font-semibold text-ink">
                {formatIdr(batch.total_gross_amount ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-muted">PPh 21</p>
              <p className="font-mono font-semibold text-ink">
                {formatIdr(batch.total_pph21_amount ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-muted">BPJS (Emp / Er)</p>
              <p className="font-mono font-semibold text-ink">
                {formatIdr(batch.total_bpjs_employee ?? 0)} /{" "}
                {formatIdr(batch.total_bpjs_employer ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-muted">Claim Deduction (PP 36/2021)</p>
              <p className="font-mono font-semibold text-warning">
                {formatIdr(batch.total_shortage_deduction ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-muted">Net Take-Home</p>
              <p className="font-mono font-semibold text-positive">
                {formatIdr(batch.total_net_amount ?? 0)}
              </p>
            </div>
          </div>

          {batch.status === "AWAITING_AUDITOR_SIGN_OFF" ? (
            <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-ink">
              Awaiting External Auditor sign-off (24-hour 256-bit link sent to the verified auditor). Disbursement remains locked until status reaches APPROVED_FOR_DISBURSEMENT.
              {batch.auditor_challenge_expires_at
                ? ` Expires: ${formatDateTimeId(batch.auditor_challenge_expires_at)}`
                : ""}
            </div>
          ) : null}

          {batch.items.length > 0 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line font-mono text-[10.5px] uppercase text-muted">
                  <tr>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Gross</th>
                    <th className="py-2 pr-3">PPh 21</th>
                    <th className="py-2 pr-3">BPJS Emp/Er</th>
                    <th className="py-2 pr-3">Claim Ded. (Carry)</th>
                    <th className="py-2">Take-Home</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {batch.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-ink">{item.employee_name ?? item.employee_id}</p>
                        <p className="font-mono text-[10.5px] text-muted">
                          {item.employee_code} · {item.bank_code ?? "-"} {item.bank_account_number ?? ""}
                        </p>
                      </td>
                      <td className="py-2 pr-3 font-mono text-ink">{formatIdr(item.gross_salary)}</td>
                      <td className="py-2 pr-3 font-mono text-ink">
                        {formatIdr(item.pph21_employee)} ({item.pph21_mode})
                      </td>
                      <td className="py-2 pr-3 font-mono text-muted">
                        {formatIdr(
                          item.bpjs_kes_employee + item.bpjs_jht_employee + item.bpjs_jp_employee,
                        )}{" "}
                        / {formatIdr(item.bpjs_employer_total)}
                      </td>
                      <td className="py-2 pr-3 font-mono text-ink">
                        {formatIdr(item.shortage_claim_deduction)}
                        {item.shortage_claim_carry_forward > 0
                          ? ` (Carry: ${formatIdr(item.shortage_claim_carry_forward)})`
                          : ""}
                      </td>
                      <td className="py-2 font-mono font-semibold text-positive">
                        {formatIdr(item.net_take_home_pay)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {batch.payout_batch ? (
            <div className="mt-3 rounded-xl border border-line p-3 text-xs">
              <p className="font-semibold text-ink">
                Payout Batch {batch.payout_batch.batch_reference} · {batch.payout_batch.status}
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {batch.payout_batch.items.map((pi) => (
                  <div
                    key={pi.id}
                    className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5"
                  >
                    <div>
                      <p className="font-medium text-ink">{pi.account_holder_name}</p>
                      <p className="font-mono text-[10.5px] text-muted">
                        {pi.bank_code} {pi.account_number}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold text-ink">{formatIdr(pi.amount)}</p>
                      <p
                        className={`font-mono text-[10px] ${
                          pi.status === "FAILED" ? "text-danger" : "text-positive"
                        }`}
                      >
                        {pi.status}
                        {pi.failure_code ? ` · ${pi.failure_code}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}
