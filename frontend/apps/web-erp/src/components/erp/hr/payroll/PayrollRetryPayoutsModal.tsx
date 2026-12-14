"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpCodeBadge,
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpLedgerPanel } from "@/components/erp/shared/ui/ErpLedgerPanel";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  buildDefaultPayoutEdit,
  FailedPayoutItemCard,
  type FailedPayoutEdit,
} from "./FailedPayoutItemCard";
import { pluralize } from "./payrollUtils";

interface PayrollRetryPayoutsModalProps {
  open: boolean;
  batch: PayrollBatchDto | null;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (payload: {
    updates: Array<{
      payout_item_id: string;
      bank_code: string;
      bank_account_number: string;
      bank_account_holder: string;
    }>;
  }) => Promise<void>;
}

export function PayrollRetryPayoutsModal({
  open,
  batch,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: PayrollRetryPayoutsModalProps) {
  if (!batch) {
    return (
      <ErpSheetModal
        open={false}
        onClose={onClose}
        onExited={onExited}
        titleId="payroll-retry-modal-title"
        title="Retry Failed Payouts"
      >
        {null}
      </ErpSheetModal>
    );
  }

  return (
    <PayrollRetryPayoutsModalContent
      key={batch.id}
      open={open}
      batch={batch}
      submitting={submitting}
      onClose={onClose}
      onExited={onExited}
      onConfirm={onConfirm}
    />
  );
}

function PayrollRetryPayoutsModalContent({
  open,
  batch,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: Omit<PayrollRetryPayoutsModalProps, "batch"> & { batch: PayrollBatchDto }) {
  const failedItems = (batch.payout_batch?.items ?? []).filter((pi) => pi.status === "FAILED");
  const totalRetryAmount = failedItems.reduce((sum, item) => sum + item.amount, 0);

  const [edits, setEdits] = useState<Record<string, FailedPayoutEdit>>(() =>
    Object.fromEntries(failedItems.map((pi) => [pi.id, buildDefaultPayoutEdit(pi)])),
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await onConfirm({
      updates: failedItems.map((pi) => ({
        payout_item_id: pi.id,
        ...(edits[pi.id] ?? buildDefaultPayoutEdit(pi)),
      })),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="payroll-retry-modal-title"
      title="Retry Failed Payouts"
      titleBadge={<ErpCodeBadge code={batch.batch_number} />}
      subtitle="Only FAILED items resend (COMPLETED recipients are never double-paid). Fix bank details before retrying."
      panelClassName="w-full max-w-2xl"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={failedItems.length === 0}
      submitVariant="warning"
      submitIcon={<RefreshCw className="size-3.5" aria-hidden />}
      submitLabel={
        submitting
          ? "Retrying..."
          : `Retry ${pluralize(failedItems.length, "Failed Payout")}`
      }
    >
      <div className="space-y-6 p-5 sm:p-7">
        <ErpSheetSummaryStrip
          items={[
            {
              label: "Failed Transfers",
              value: pluralize(failedItems.length, "item"),
            },
            {
              label: "Total Retry Amount",
              value: formatIdr(totalRetryAmount),
              mono: true,
              tone: "danger",
            },
          ]}
        />

        <ErpLedgerPanel className="bg-bg/40">
          <ul className="divide-y divide-line">
            {failedItems.map((pi) => {
              const val = edits[pi.id] ?? buildDefaultPayoutEdit(pi);
              return (
                <FailedPayoutItemCard
                  key={pi.id}
                  item={pi}
                  value={val}
                  onChange={(patch) =>
                    setEdits((prev) => ({
                      ...prev,
                      [pi.id]: { ...val, ...patch },
                    }))
                  }
                />
              );
            })}
          </ul>
        </ErpLedgerPanel>
      </div>
    </ErpSheetModal>
  );
}
