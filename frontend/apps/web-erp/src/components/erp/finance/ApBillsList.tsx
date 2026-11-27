"use client";

import type { ApBillDto, CashBankAccountDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface ApBillsListProps {
  bills: ApBillDto[];
  isFiltered?: boolean;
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
  isFiltered = false,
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
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Supplier Bills match the current status or search filter."
            : "No Supplier Bills found in scope."
        }
      />
    );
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
                      !bill.three_way_match.is_po_linked
                        ? "border border-line bg-bg text-muted"
                        : bill.three_way_match.matched
                          ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                          : "bg-danger-soft text-danger-ink"
                    }`}
                  >
                    {!bill.three_way_match.is_po_linked
                      ? "Direct / Non-PO"
                      : bill.three_way_match.matched
                        ? "3-Way Matched"
                        : "Mismatch"}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-ink">
                  {bill.supplier_name} {bill.po_number ? `· PO: ${bill.po_number}` : "· Non-PO"} ·{" "}
                  {bill.branch_name} · Due {bill.due_date ?? "—"}
                </p>
                {bill.vendor_invoice_no || bill.tax_invoice_no ? (
                  <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                    {bill.vendor_invoice_no ? `Vendor Inv: ${bill.vendor_invoice_no}` : ""}
                    {bill.vendor_invoice_no && bill.tax_invoice_no ? " · " : ""}
                    {bill.tax_invoice_no ? `Faktur Pajak: ${bill.tax_invoice_no}` : ""}
                  </p>
                ) : null}
                <p className="text-[11px] text-muted">
                  Total: {formatIdr(bill.total_amount)} · Paid: {formatIdr(bill.paid_amount)} ·{" "}
                  {bill.status === "CANCELLED"
                    ? "Cancelled — No Open AP"
                    : bill.status === "DRAFT"
                      ? "Draft — Pending Submission"
                      : `Open AP: ${formatIdr(bill.remaining_balance)}`}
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
              <div className="mt-3 space-y-2 rounded-xl border border-line bg-bg/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-[11px]">
                  <span className="font-medium text-muted">Beneficiary Bank Account:</span>
                  {bill.supplier_bank_account_number ? (
                    <span className="font-mono font-semibold text-ink">
                      {bill.supplier_bank_code ? `${bill.supplier_bank_code} · ` : ""}
                      {bill.supplier_bank_account_number}
                      {bill.supplier_bank_account_holder
                        ? ` (${bill.supplier_bank_account_holder})`
                        : ""}
                    </span>
                  ) : (
                    <span className="text-warning-ink">
                      No disbursement bank account registered for {bill.supplier_name ?? "supplier"}.
                    </span>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <select
                    id={`ap-cash-account-${bill.id}`}
                    name="cash_bank_account_id"
                    aria-label="Cash or bank account"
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
                    id={`ap-pay-amount-${bill.id}`}
                    name="pay_amount"
                    aria-label="Payment amount"
                    type="number"
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount"
                    className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                  />
                  <input
                    id={`ap-transfer-ref-${bill.id}`}
                    name="transfer_reference"
                    aria-label="Transfer reference"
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
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
