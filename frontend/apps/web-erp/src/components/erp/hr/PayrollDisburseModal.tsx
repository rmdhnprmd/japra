"use client";

import type { CashBankAccountDto, PayrollBatchDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { formatIdr } from "@/lib/workspace/formatters";

interface PayrollDisburseModalProps {
  open: boolean;
  batch: PayrollBatchDto | null;
  accounts: CashBankAccountDto[];
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (payload: {
    cash_bank_account_id: string;
    posting_date?: string;
    payment_channel: "XENPAYOUTS" | "BANK_TRANSFER";
    failed_employee_ids?: string[];
  }) => Promise<void>;
}

export function PayrollDisburseModal({
  open,
  batch,
  accounts,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: PayrollDisburseModalProps) {
  return (
    <ErpModal
      open={open && Boolean(batch)}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-lg"
      ariaLabel={batch ? `Disburse Payroll ${batch.batch_number}` : "Disburse Payroll"}
    >
      {batch ? (
        <PayrollDisburseModalContent
          key={batch.id}
          batch={batch}
          accounts={accounts}
          submitting={submitting}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </ErpModal>
  );
}

function PayrollDisburseModalContent({
  batch,
  accounts,
  submitting,
  onClose,
  onConfirm,
}: Omit<PayrollDisburseModalProps, "open" | "onExited" | "batch"> & { batch: PayrollBatchDto }) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState<"XENPAYOUTS" | "BANK_TRANSFER">("XENPAYOUTS");
  const [failedEmpIds, setFailedEmpIds] = useState<string[]>([]);

  function toggleFailed(empId: string) {
    setFailedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onConfirm({
      cash_bank_account_id: accountId,
      posting_date: postingDate,
      payment_channel: channel,
      ...(failedEmpIds.length > 0 ? { failed_employee_ids: failedEmpIds } : {}),
    });
  }

  return (
    <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Step 4 · Disburse Payroll ({batch.batch_number})
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div className="rounded-xl bg-surface-2 p-3">
            <p className="text-muted">Total Net Disbursement</p>
            <p className="font-mono text-base font-semibold text-ink">
              {formatIdr(batch.total_net_amount ?? 0)}
            </p>
          </div>

          <div>
            <label className="block font-medium text-ink">Source Cash / Bank Account *</label>
            <select
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.account_type}) — {formatIdr(acc.balance)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-medium text-ink">GL Posting Date</label>
              <input
                type="date"
                value={postingDate}
                onChange={(e) => setPostingDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              />
            </div>
            <div>
              <label className="block font-medium text-ink">Disbursement Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as "XENPAYOUTS" | "BANK_TRANSFER")}
                className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
              >
                <option value="XENPAYOUTS">XenPayouts Batch</option>
                <option value="BANK_TRANSFER">Manual Bank Transfer</option>
              </select>
            </div>
          </div>

          {batch.items.length > 0 ? (
            <div className="rounded-xl border border-line p-3">
              <p className="font-medium text-ink">
                Simulate Partial Bank Rejection (optional, tests account 2120 reversal):
              </p>
              <div className="mt-2 max-h-32 space-y-1 overflow-y-auto">
                {batch.items.map((item) => (
                  <label key={item.id} className="flex items-center gap-2 text-muted">
                    <input
                      type="checkbox"
                      checked={failedEmpIds.includes(item.employee_id)}
                      onChange={() => toggleFailed(item.employee_id)}
                    />
                    <span>
                      {item.employee_name} ({formatIdr(item.net_take_home_pay)})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !accountId}
              className="rounded-lg bg-positive px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Posting GL..." : "Confirm Disbursement"}
            </button>
          </div>
        </form>
      </div>
  );
}
