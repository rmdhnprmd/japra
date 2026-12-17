"use client";

import type { BankExportFormat, PayrollBatchDto } from "@japra/api-contract";
import { CheckCircle2, Download } from "lucide-react";
import { useState } from "react";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { pluralize } from "./payrollUtils";

interface PayrollPayoutSectionProps {
  batchId: string;
  payoutBatch: NonNullable<PayrollBatchDto["payout_batch"]>;
  canDisburse: boolean;
  submitting: boolean;
  onExportBankFile?: (batchId: string, format: BankExportFormat) => Promise<void>;
  onConfirmBankTransfer?: (batchId: string, reference?: string) => Promise<void>;
}

const PAYOUT_STATUS_OVERRIDES = {
  PENDING: "surface",
  DISBURSED: "mint",
  FAILED: "danger",
} as const;

export function PayrollPayoutSection({
  batchId,
  payoutBatch,
  canDisburse,
  submitting,
  onExportBankFile,
  onConfirmBankTransfer,
}: PayrollPayoutSectionProps) {
  const [exportFormat, setExportFormat] = useState<BankExportFormat>(
    payoutBatch.bank_export_format ?? "BCA_KLIKBISNIS",
  );
  const [transferRef, setTransferRef] = useState(payoutBatch.manual_transfer_reference ?? "");

  const hasPendingManualItems =
    (payoutBatch.channel === "BANK_FILE_EXPORT" || payoutBatch.channel === "BANK_TRANSFER") &&
    payoutBatch.items.some((pi) => (pi.transfer_status ?? pi.status) === "PENDING");

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-xs font-semibold text-ink">Payout Execution</h4>
          <span className="font-mono text-[11px] text-muted">{payoutBatch.batch_reference}</span>
          {payoutBatch.channel ? (
            <ErpStatusBadge tone="sky" mono={false}>
              {formatEnumLabel(payoutBatch.channel)}
            </ErpStatusBadge>
          ) : null}
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] tabular-nums text-muted">
            {pluralize(payoutBatch.total_recipients, "transfer")} ·{" "}
            <span className="font-mono font-medium text-ink">
              {formatIdr(payoutBatch.total_amount)}
            </span>
          </span>
          <ErpStatusBadge
            tone={resolveErpStatusTone(payoutBatch.status, undefined, "sky")}
            mono={false}
          >
            {formatEnumLabel(payoutBatch.status)}
          </ErpStatusBadge>
        </div>
      </div>

      {canDisburse && onExportBankFile ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--erp-r-tile)] border border-line bg-surface px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-muted">Bank Mass Transfer CSV:</span>
            <ErpSelect
              aria-label="Bank mass transfer export format"
              className="h-8 text-xs"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as BankExportFormat)}
              disabled={submitting}
            >
              <option value="BCA_KLIKBISNIS">BCA KlikBisnis</option>
              <option value="MANDIRI_MCM">Mandiri MCM</option>
              <option value="BNI">BNI Direct</option>
              <option value="BRI">BRI CMS</option>
            </ErpSelect>
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={() => onExportBankFile(batchId, exportFormat)}
            >
              <Download className="size-3.5" aria-hidden />
              <span>Export Bank File</span>
            </ErpButton>
          </div>

          {hasPendingManualItems && onConfirmBankTransfer ? (
            <div className="flex flex-wrap items-center gap-2">
              <ErpInput
                aria-label="Manual bank transfer reference"
                placeholder="Bank Ref / Kode Transaksi..."
                className="h-8 w-44 text-xs"
                value={transferRef}
                onChange={(e) => setTransferRef(e.target.value)}
                disabled={submitting}
              />
              <ErpButton
                type="button"
                variant="positive"
                size="sm"
                disabled={submitting}
                onClick={() => onConfirmBankTransfer(batchId, transferRef.trim() || undefined)}
              >
                <CheckCircle2 className="size-3.5" aria-hidden />
                <span>Confirm Bank Transfer</span>
              </ErpButton>
            </div>
          ) : null}
        </div>
      ) : null}

      <ErpLedgerPanel className="bg-surface">
        <ul className="divide-y divide-line">
          {payoutBatch.items.map((pi) => {
            const effectiveStatus = pi.transfer_status ?? pi.status;
            const refId = pi.external_reference ?? pi.xendit_disbursement_id;
            const failureNote = pi.failure_reason ?? pi.failure_code;

            return (
              <li
                key={pi.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">{pi.account_holder_name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    {pi.bank_code} · {pi.account_number}
                    {refId ? ` · Ref: ${refId}` : ""}
                  </p>
                  {failureNote ? (
                    <p className="mt-0.5 text-[11px] text-danger">{failureNote}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold tabular-nums text-ink">
                    {formatIdr(pi.amount)}
                  </span>
                  <ErpStatusBadge
                    tone={resolveErpStatusTone(effectiveStatus, PAYOUT_STATUS_OVERRIDES, "surface")}
                    shape="rounded"
                    mono={false}
                  >
                    {formatEnumLabel(effectiveStatus)}
                  </ErpStatusBadge>
                </div>
              </li>
            );
          })}
        </ul>
      </ErpLedgerPanel>
    </section>
  );
}
