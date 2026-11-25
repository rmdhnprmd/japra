"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface ApBillsListProps {
  bills: ApBillDto[];
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canVerify: boolean;
  canPay: boolean;
  submitting: boolean;
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onPay: (
    billId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) => Promise<boolean>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

export function ApBillsList({
  bills,
  accounts,
  currentUserId,
  canVerify,
  canPay,
  submitting,
  onVerify,
  onEscalateVerify,
  onPay,
  onRequestEmergencySettlement,
}: ApBillsListProps) {
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  if (bills.length === 0) {
    return <ErpStatusBox message="No Supplier Bills found in scope." />;
  }

  async function handleConfirmPay(billId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await onPay(billId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    if (ok) {
      setPayingBillId(null);
      setTransferRef("");
    }
  }

  return (
    <div className="space-y-3">
      {bills.map((bill) => {
        const isSelfMaker = bill.created_by === currentUserId;
        const branchAccounts = accounts.filter((a) => a.branch_id === bill.branch_id);
        return (
          <div key={bill.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs font-semibold text-accent">{bill.bill_number}</p>
                  <span className="rounded bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                    {bill.sod_path}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                      bill.three_way_match.matched
                        ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                        : "bg-danger-soft text-danger-ink"
                    }`}
                  >
                    {bill.three_way_match.matched ? "3-Way Matched" : "Mismatch"}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-ink">
                  {bill.supplier_name} {bill.po_number ? `· PO: ${bill.po_number}` : "· Non-PO"} ·{" "}
                  {bill.branch_name} · Due {bill.due_date ?? "—"}
                </p>
                <p className="text-[11px] text-muted">
                  Total: {formatIdr(bill.total_amount)} · Paid: {formatIdr(bill.paid_amount)} · Open
                  AP: {formatIdr(bill.remaining_balance)}
                </p>
                {!bill.three_way_match.matched && bill.three_way_match.mismatch_reason ? (
                  <p className="mt-1 text-[11px] text-danger-ink">
                    {bill.three_way_match.mismatch_reason}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {bill.status}
                </span>
                {canVerify && bill.status === "PENDING_VERIFICATION" && !isSelfMaker ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onVerify(bill.id)}
                    className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                  >
                    Verify 3-Way Match
                  </button>
                ) : null}
                {bill.status === "PENDING_VERIFICATION" ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onEscalateVerify(bill.id)}
                    className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink"
                  >
                    Escalate Verify (TA)
                  </button>
                ) : null}
                {canPay && ["APPROVED", "PARTIALLY_PAID"].includes(bill.status) && !isSelfMaker ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPayingBillId(payingBillId === bill.id ? null : bill.id);
                      setPayAmount(String(bill.remaining_balance));
                      setCashBankAccountId(branchAccounts[0]?.id ?? "");
                    }}
                    className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg"
                  >
                    Pay AP
                  </button>
                ) : null}
                {["APPROVED", "PARTIALLY_PAID"].includes(bill.status) ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void onRequestEmergencySettlement(bill)}
                    className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink"
                  >
                    Request TA Settlement
                  </button>
                ) : null}
              </div>
            </div>
            {payingBillId === bill.id ? (
              <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg/60 p-3 sm:grid-cols-4">
                <select
                  value={cashBankAccountId}
                  onChange={(e) => setCashBankAccountId(e.target.value)}
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="">Select Branch Cash/Bank...</option>
                  {branchAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatIdr(a.balance)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount"
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
                <input
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="Transfer Reference"
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmPay(bill.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                >
                  Confirm Disbursement
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
