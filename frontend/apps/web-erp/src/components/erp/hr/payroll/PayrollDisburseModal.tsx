"use client";

import type {
  BankExportFormat,
  CashBankAccountDto,
  PayrollBatchDto,
  PayrollDisburseChannel,
} from "@japra/api-contract";
import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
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
    payment_channel: PayrollDisburseChannel;
    bank_export_format?: BankExportFormat;
  }) => Promise<void>;
}

const CHANNEL_OPTIONS: Array<{ value: PayrollDisburseChannel; label: string }> = [
  { value: "XENPAYOUTS", label: "Live Xendit Payouts" },
  { value: "BANK_FILE_EXPORT", label: "Bank Mass Export" },
  { value: "BANK_TRANSFER", label: "Direct Bank Mark" },
];

const BANK_EXPORT_OPTIONS: Array<{ value: BankExportFormat; label: string }> = [
  { value: "BCA_KLIKBISNIS", label: "BCA KlikBisnis (CSV)" },
  { value: "MANDIRI_MCM", label: "Mandiri MCM / Kopra (CSV)" },
  { value: "BNI", label: "BNI Direct Mass Transfer (CSV)" },
  { value: "BRI", label: "BRI CMS / Qlola (CSV)" },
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
  const [channel, setChannel] = useState<PayrollDisburseChannel>("XENPAYOUTS");
  const [bankExportFormat, setBankExportFormat] = useState<BankExportFormat>("BCA_KLIKBISNIS");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await onConfirm({
      cash_bank_account_id: accountId,
      posting_date: postingDate,
      payment_channel: channel,
      ...(channel === "BANK_FILE_EXPORT" ? { bank_export_format: bankExportFormat } : {}),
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
      submitLabel={submitting ? "Disbursing..." : "Confirm Disbursement"}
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
            <p id="payroll-disburse-channel-label" className="mb-1.5 text-xs font-medium text-ink">
              Disbursement Channel
            </p>
            <ErpSegmentedControl
              ariaLabelledBy="payroll-disburse-channel-label"
              options={CHANNEL_OPTIONS}
              value={channel}
              onChange={setChannel}
              disabled={submitting}
            />
            <p className="mt-1.5 text-[11px] text-muted">
              {channel === "XENPAYOUTS"
                ? "Dispatches real-time bank transfers via Xendit Disbursements API with deterministic idempotency keys & webhook reconciliation."
                : channel === "BANK_FILE_EXPORT"
                  ? "Stages payout for formula-safe BCA/Mandiri/BNI/BRI mass transfer file download, followed by manual confirmation."
                  : "Marks payout as settled immediately after manual bank execution."}
            </p>
          </div>

          {channel === "BANK_FILE_EXPORT" ? (
            <ErpFormField
              htmlFor="payroll-disburse-export-format"
              label="Indonesian Bank Export Format"
              required
            >
              <ErpSelect
                id="payroll-disburse-export-format"
                value={bankExportFormat}
                onChange={(e) => setBankExportFormat(e.target.value as BankExportFormat)}
              >
                {BANK_EXPORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          ) : null}
        </div>
      </div>
    </ErpSheetModal>
  );
}
