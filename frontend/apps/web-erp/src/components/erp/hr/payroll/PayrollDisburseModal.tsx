"use client";

import type { CashBankAccountDto, PayrollBatchDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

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
    <ErpModalFrame
      eyebrow={batch.batch_number}
      title="Step 4 · Disburse Payroll"
      onClose={onClose}
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="text-muted">Total Net Disbursement</p>
          <p className="font-mono text-base font-semibold text-ink">
            {formatIdr(batch.total_net_amount ?? 0)}
          </p>
        </div>

        <ErpFormField htmlFor="payroll-disburse-account" label="Source Cash / Bank Account" required>
          <ErpSelect
            id="payroll-disburse-account"
            required
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({formatEnumLabel(acc.account_type)}) — {formatIdr(acc.balance)}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor="payroll-disburse-date" label="GL Posting Date">
            <ErpInput
              id="payroll-disburse-date"
              type="date"
              value={postingDate}
              onChange={(e) => setPostingDate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="payroll-disburse-channel" label="Disbursement Channel">
            <ErpSelect
              id="payroll-disburse-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as "XENPAYOUTS" | "BANK_TRANSFER")}
            >
              <option value="XENPAYOUTS">XenPayouts Batch</option>
              <option value="BANK_TRANSFER">Manual Bank Transfer</option>
            </ErpSelect>
          </ErpFormField>
        </div>

        {batch.items.length > 0 ? (
          <div className="rounded-xl border border-line p-3">
            <p className="font-medium text-ink">
              Simulate Partial Bank Rejection (optional, tests account 2120 reversal):
            </p>
            <div className="mt-2 max-h-32 space-y-1 overflow-y-auto">
              {batch.items.map((item) => (
                <ErpCheckboxField
                  key={item.id}
                  checked={failedEmpIds.includes(item.employee_id)}
                  onChange={() => toggleFailed(item.employee_id)}
                  label={`${item.employee_name} (${formatIdr(item.net_take_home_pay)})`}
                  labelClassName="text-muted"
                />
              ))}
            </div>
          </div>
        ) : null}

        <ErpModalFooter
          onCancel={onClose}
          submitting={submitting}
          submitDisabled={!accountId}
          submitTone="positive"
          submitLabel={submitting ? "Posting GL..." : "Confirm Disbursement"}
        />
      </form>
    </ErpModalFrame>
  );
}
