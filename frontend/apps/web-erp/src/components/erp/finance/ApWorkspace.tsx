"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  escalateVerifyBill,
  fetchApBills,
  payApBill,
  requestApEmergencySettlement,
  verifyBillThreeWay,
} from "@/lib/workspace/workspaceClient";

export function ApWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;

  const [bills, setBills] = useState<ApBillDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const perms = context?.user.permissions ?? [];
  const isTa = Boolean(context?.user.is_tenant_admin);
  const canVerify = Boolean(context && (isTa || perms.includes("purchasing.verify_3way")));
  const canPay = Boolean(context && (isTa || perms.includes("purchasing.pay_bill") || perms.includes("finance.pay_disbursement")));

  const loadData = useCallback(async () => {
    const res = await fetchApBills(branchParam);
    if (res.ok && res.data) {
      setBills(res.data.data);
      setAccounts(res.data.cash_bank_accounts);
    } else {
      handleApiError(res.data, "Failed to load AP bills.");
    }
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchApBills(branchParam).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setBills(res.data.data);
        setAccounts(res.data.cash_bank_accounts);
      } else {
        handleApiError(res.data, "Failed to load AP bills.");
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleVerify(billId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await verifyBillThreeWay(billId);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "3-Way Match verification failed.");
      return;
    }
    feedback.setNotice(`3-Way Match verified (${res.data?.sod_path}) & AP accrual posted to GL.`);
    await loadData();
  }

  async function handleEscalateVerify(billId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await escalateVerifyBill(billId);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to escalate bill verification.");
      return;
    }
    feedback.setNotice("Supplier Bill escalated to Tenant Admin Approval Inbox (Path 4).");
    await loadData();
  }

  async function handlePay(billId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await payApBill(billId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to pay AP bill.");
      return;
    }
    setPayingBillId(null);
    setTransferRef("");
    feedback.setNotice("AP payment recorded & Cash/Bank journal posted (2101 -> Cash/Bank).");
    await loadData();
  }

  async function handleRequestEmergencySettlement(bill: ApBillDto) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await requestApEmergencySettlement(bill.id, { amount: bill.remaining_balance });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to escalate AP emergency settlement.");
      return;
    }
    feedback.setNotice("Submitted to Tenant Admin Approval Inbox for Executive Emergency Settlement.");
    await loadData();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Accounts Payable & 3-Way Match"
        title="AP Verification & 4-Path SoD Disbursement"
        description="Verify PO vs GRN vs Supplier Bill (2105 -> 2101), settle AP across 4 SoD paths, or route to TA Executive Emergency Settlement."
      />
      <FinanceSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">Loading Supplier Bills...</div>
      ) : bills.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">No Supplier Bills found in scope.</div>
      ) : (
        <div className="space-y-3">
          {bills.map((bill) => {
            const isSelfMaker = bill.created_by === context?.user.id;
            const branchAccounts = accounts.filter((a) => a.branch_id === bill.branch_id);
            return (
              <div key={bill.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-accent">{bill.bill_number}</p>
                      <span className="rounded bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">{bill.sod_path}</span>
                      <span className={`rounded px-2 py-0.5 font-mono text-[10px] ${bill.three_way_match.matched ? "bg-tint-mint text-[var(--tint-ink-mint)]" : "bg-danger-soft text-danger-ink"}`}>
                        {bill.three_way_match.matched ? "3-Way Matched" : "Mismatch"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-ink">
                      {bill.supplier_name} {bill.po_number ? `· PO: ${bill.po_number}` : "· Non-PO"} · {bill.branch_name} · Due {bill.due_date ?? "—"}
                    </p>
                    <p className="text-[11px] text-muted">
                      Total: {formatIdr(bill.total_amount)} · Paid: {formatIdr(bill.paid_amount)} · Open AP: {formatIdr(bill.remaining_balance)}
                    </p>
                    {!bill.three_way_match.matched && bill.three_way_match.mismatch_reason ? (
                      <p className="mt-1 text-[11px] text-danger-ink">{bill.three_way_match.mismatch_reason}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{bill.status}</span>
                    {canVerify && bill.status === "PENDING_VERIFICATION" && !isSelfMaker ? (
                      <button type="button" disabled={submitting} onClick={() => handleVerify(bill.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                        Verify 3-Way Match
                      </button>
                    ) : null}
                    {bill.status === "PENDING_VERIFICATION" ? (
                      <button type="button" disabled={submitting} onClick={() => handleEscalateVerify(bill.id)} className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink">
                        Escalate Verify (TA)
                      </button>
                    ) : null}
                    {canPay && ["APPROVED", "PARTIALLY_PAID"].includes(bill.status) && !isSelfMaker ? (
                      <button type="button" onClick={() => {
                        setPayingBillId(payingBillId === bill.id ? null : bill.id);
                        setPayAmount(String(bill.remaining_balance));
                        setCashBankAccountId(branchAccounts[0]?.id ?? "");
                      }} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg">
                        Pay AP
                      </button>
                    ) : null}
                    {["APPROVED", "PARTIALLY_PAID"].includes(bill.status) ? (
                      <button type="button" disabled={submitting} onClick={() => handleRequestEmergencySettlement(bill)} className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink">
                        Request TA Settlement
                      </button>
                    ) : null}
                  </div>
                </div>
                {payingBillId === bill.id ? (
                  <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg/60 p-3 sm:grid-cols-4">
                    <select value={cashBankAccountId} onChange={(e) => setCashBankAccountId(e.target.value)} className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink">
                      <option value="">Select Branch Cash/Bank...</option>
                      {branchAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatIdr(a.balance)})</option>)}
                    </select>
                    <input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Amount" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                    <input value={transferRef} onChange={(e) => setTransferRef(e.target.value)} placeholder="Transfer Reference" className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink" />
                    <button type="button" disabled={submitting} onClick={() => handlePay(bill.id)} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white">
                      Confirm Disbursement
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

