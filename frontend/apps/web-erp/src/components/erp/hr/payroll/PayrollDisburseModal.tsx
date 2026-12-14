"use client";

import type { CashBankAccountDto, PayrollBatchDto } from "@japra/api-contract";
import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpCheckboxField,
  ErpFormField,
  ErpInput,
  ErpSegmentedControl,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpCodeBadge,
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { getPayrollScopeMeta, pluralize } from "./payrollUtils";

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

const CHANNEL_OPTIONS = [
  { value: "XENPAYOUTS" as const, label: "XenPayouts Batch" },
  { value: "BANK_TRANSFER" as const, label: "Manual Bank Transfer" },
];

export function PayrollDisburseModal({
  open,
  batch,
  accounts,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: PayrollDisburseModalProps) {
  if (!batch) {
    return (
      <ErpSheetModal
        open={false}
        onClose={onClose}
        onExited={onExited}
        titleId="payroll-disburse-modal-title"
        title="Disburse Payroll"
      >
        {null}
      </ErpSheetModal>
    );
  }

  return (
    <PayrollDisburseModalContent
      key={batch.id}
      open={open}
      batch={batch}
      accounts={accounts}
      submitting={submitting}
      onClose={onClose}
      onExited={onExited}
      onConfirm={onConfirm}
    />
  );
}

function PayrollDisburseModalContent({
  open,
  batch,
  accounts,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: Omit<PayrollDisburseModalProps, "batch"> & { batch: PayrollBatchDto }) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [postingDate, setPostingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState<"XENPAYOUTS" | "BANK_TRANSFER">("XENPAYOUTS");
  const [failedEmpIds, setFailedEmpIds] = useState<string[]>([]);

  function toggleFailed(empId: string) {
    setFailedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId],
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await onConfirm({
      cash_bank_account_id: accountId,
      posting_date: postingDate,
      payment_channel: channel,
      ...(failedEmpIds.length > 0 ? { failed_employee_ids: failedEmpIds } : {}),
    });
  }

  const scopeMeta = getPayrollScopeMeta(batch.batch_scope);

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="payroll-disburse-modal-title"
      title="Disburse Payroll"
      titleBadge={<ErpCodeBadge code={batch.batch_number} />}
      subtitle={`Settle net take-home payouts and post GL journal entries for ${batch.period_year_month}.`}
      panelClassName="w-full max-w-xl"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!accountId}
      submitVariant="positive"
      submitIcon={<Send className="size-3.5" aria-hidden />}
      submitLabel={submitting ? "Posting GL..." : "Confirm Disbursement"}
    >
      <div className="space-y-6 p-5 sm:p-7">
        <ErpSheetSummaryStrip
          items={[
            {
              label: "Net Disbursement",
              value: formatIdr(batch.total_net_amount ?? 0),
              mono: true,
              tone: "positive",
            },
            {
              label: "Recipients",
              value: pluralize(batch.recipient_count, "employee"),
            },
            {
              label: "Scope",
              value: scopeMeta.label,
            },
          ]}
        />

        <div className="space-y-4 border-t border-line pt-5">
          <ErpFormField
            htmlFor="payroll-disburse-account"
            label="Source Cash / Bank Account"
            required
          >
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

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField htmlFor="payroll-disburse-date" label="GL Posting Date">
              <ErpInput
                id="payroll-disburse-date"
                type="date"
                mono
                value={postingDate}
                onChange={(e) => setPostingDate(e.target.value)}
              />
            </ErpFormField>

            <div>
              <p id="payroll-disburse-channel-label" className="text-xs font-medium text-ink">
                Disbursement Channel
              </p>
              <ErpSegmentedControl
                ariaLabelledBy="payroll-disburse-channel-label"
                options={CHANNEL_OPTIONS}
                value={channel}
                onChange={setChannel}
                disabled={submitting}
              />
            </div>
          </div>
        </div>

        {batch.items.length > 0 ? (
          <details className="rounded-[var(--erp-r-tile)] border border-line bg-bg/40 px-4 py-3 text-xs">
            <summary className="cursor-pointer select-none font-medium text-muted hover:text-ink">
              Simulate partial bank rejection (optional · Account 2120 reversal)
              {failedEmpIds.length > 0 ? ` · ${failedEmpIds.length} selected` : ""}
            </summary>
            <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto border-t border-line pt-3">
              {batch.items.map((item) => (
                <ErpCheckboxField
                  key={item.id}
                  checked={failedEmpIds.includes(item.employee_id)}
                  onChange={() => toggleFailed(item.employee_id)}
                  label={`${item.employee_name ?? item.employee_id} (${formatIdr(item.net_take_home_pay)})`}
                  labelClassName="text-muted"
                />
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </ErpSheetModal>
  );
}
