"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModalFooter, ErpModalFrame } from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  buildDefaultPayoutEdit,
  FailedPayoutItemCard,
  type FailedPayoutEdit,
} from "./FailedPayoutItemCard";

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
  return (
    <ErpModal
      open={open && Boolean(batch)}
      onClose={onClose}
      onExited={onExited}
      panelClassName="w-full max-w-lg"
      ariaLabel={batch ? `Retry Failed Payouts ${batch.batch_number}` : "Retry Failed Payouts"}
    >
      {batch ? (
        <PayrollRetryPayoutsModalContent
          key={batch.id}
          batch={batch}
          submitting={submitting}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </ErpModal>
  );
}

function PayrollRetryPayoutsModalContent({
  batch,
  submitting,
  onClose,
  onConfirm,
}: Omit<PayrollRetryPayoutsModalProps, "open" | "onExited" | "batch"> & { batch: PayrollBatchDto }) {
  const failedItems = (batch.payout_batch?.items ?? []).filter((pi) => pi.status === "FAILED");
  const [edits, setEdits] = useState<Record<string, FailedPayoutEdit>>(() =>
    Object.fromEntries(failedItems.map((pi) => [pi.id, buildDefaultPayoutEdit(pi)])),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onConfirm({
      updates: failedItems.map((pi) => ({
        payout_item_id: pi.id,
        ...(edits[pi.id] ?? buildDefaultPayoutEdit(pi)),
      })),
    });
  }

  return (
    <ErpModalFrame
      eyebrow={batch.batch_number}
      title="Retry Failed Payouts"
      subtitle="Only FAILED items resend (COMPLETED recipients are never double-paid). Fix bank account details before retrying."
      onClose={onClose}
      closeDisabled={submitting}
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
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

        <ErpModalFooter
          onCancel={onClose}
          submitting={submitting}
          submitDisabled={failedItems.length === 0}
          submitTone="warning"
          submitLabel={
            submitting
              ? "Retrying..."
              : `Retry ${failedItems.length} Failed ${failedItems.length === 1 ? "Payout" : "Payouts"}`
          }
        />
      </form>
    </ErpModalFrame>
  );
}
