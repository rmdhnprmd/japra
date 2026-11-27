"use client";

import type { CashBankAccountDto, SalesInvoiceDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatIdr } from "@/lib/workspace/formatters";

interface SalesInvoicesListProps {
  invoices: SalesInvoiceDto[];
  accounts: CashBankAccountDto[];
  currentUserId: string | undefined;
  canVerifyAr: boolean;
  submitting: boolean;
  onVerifyAr: (
    invoiceId: string,
    payload: { amount?: number; cash_bank_account_id: string; transfer_reference: string },
  ) => Promise<boolean>;
  onRequestFallback: (
    inv: SalesInvoiceDto,
    payload: { cash_bank_account_id?: string; transfer_reference: string },
  ) => Promise<void>;
}

export function SalesInvoicesList({
  invoices,
  accounts,
  currentUserId,
  canVerifyAr,
  submitting,
  onVerifyAr,
  onRequestFallback,
}: SalesInvoicesListProps) {
  const [verifyInvoiceId, setVerifyInvoiceId] = useState<string | null>(null);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [transferRef, setTransferRef] = useState("");

  if (invoices.length === 0) {
    return <ErpStatusBox message="No Sales Invoices issued yet." />;
  }

  async function handleConfirmVerify(invoiceId: string) {
    if (!cashBankAccountId || !transferRef.trim()) return;
    const ok = await onVerifyAr(invoiceId, {
      amount: payAmount ? Number(payAmount) : undefined,
      cash_bank_account_id: cashBankAccountId,
      transfer_reference: transferRef.trim(),
    });
    if (ok) {
      setVerifyInvoiceId(null);
      setTransferRef("");
    }
  }

  return (
    <div className="space-y-3">
      {invoices.map((inv) => {
        const isOpen = ["ISSUED", "PARTIALLY_PAID"].includes(inv.status);
        const isSelfMaker = inv.created_by === currentUserId;
        return (
          <div key={inv.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-accent">{inv.invoice_number}</p>
                <p className="text-xs font-medium text-ink">
                  {inv.customer_name} {inv.so_number ? `· SO: ${inv.so_number}` : ""} · Due:{" "}
                  {inv.due_date ?? "—"}
                </p>
                <p className="text-[11px] text-muted">
                  Total: {formatIdr(inv.total_amount)} · Paid: {formatIdr(inv.paid_amount)} ·
                  Credited: {formatIdr(inv.credited_amount)} · Open AR:{" "}
                  {formatIdr(inv.remaining_balance)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">
                  {inv.status}
                </span>
                {canVerifyAr && isOpen && !isSelfMaker ? (
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyInvoiceId(verifyInvoiceId === inv.id ? null : inv.id);
                      setPayAmount(String(inv.remaining_balance));
                      if (!cashBankAccountId && accounts[0]) setCashBankAccountId(accounts[0].id);
                    }}
                    className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                  >
                    Verify AR Settlement
                  </button>
                ) : null}
                {isOpen ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      void onRequestFallback(inv, {
                        cash_bank_account_id: cashBankAccountId || accounts[0]?.id,
                        transfer_reference: transferRef.trim() || `AR-REQ-${inv.invoice_number}`,
                      })
                    }
                    className="rounded-lg border border-line-strong px-2.5 py-1.5 text-[11px] font-medium text-ink"
                  >
                    Escalate TA Fallback
                  </button>
                ) : null}
              </div>
            </div>
            {verifyInvoiceId === inv.id ? (
              <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg/60 p-3 sm:grid-cols-4">
                <select
                  value={cashBankAccountId}
                  onChange={(e) => setCashBankAccountId(e.target.value)}
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="">Select Cash/Bank...</option>
                  {accounts.map((a) => (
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
                  placeholder="Transfer / Bank Statement Ref"
                  className="rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmVerify(inv.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                >
                  Confirm AR Receipt
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
