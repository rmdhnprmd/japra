"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
import { formatIdr } from "@/lib/workspace/formatters";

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
  const [edits, setEdits] = useState<
    Record<string, { bank_code: string; bank_account_number: string; bank_account_holder: string }>
  >(() =>
    Object.fromEntries(
      failedItems.map((pi) => [
        pi.id,
        {
          bank_code: pi.bank_code,
          bank_account_number: pi.account_number,
          bank_account_holder: pi.account_holder_name,
        },
      ]),
    ),
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onConfirm({
      updates: failedItems.map((pi) => ({
        payout_item_id: pi.id,
        ...(edits[pi.id] ?? {
          bank_code: pi.bank_code,
          bank_account_number: pi.account_number,
          bank_account_holder: pi.account_holder_name,
        }),
      })),
    });
  }

  return (
    <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Retry Failed Payouts · {batch.batch_number}
          </h2>
          <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
            Close
          </button>
        </div>

        <p className="mt-3 text-xs text-muted">
          Only FAILED items resend (COMPLETED recipients are never double-paid). Fix bank account details before retrying.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          {failedItems.map((pi) => {
            const val = edits[pi.id] ?? {
              bank_code: pi.bank_code,
              bank_account_number: pi.account_number,
              bank_account_holder: pi.account_holder_name,
            };
            return (
              <div key={pi.id} className="space-y-2 rounded-xl border border-line bg-surface-2/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">{pi.account_holder_name}</span>
                  <span className="font-mono font-semibold text-danger">{formatIdr(pi.amount)}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={val.bank_code}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [pi.id]: { ...val, bank_code: e.target.value },
                      }))
                    }
                    placeholder="Bank Code"
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink"
                  />
                  <input
                    type="text"
                    required
                    value={val.bank_account_number}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [pi.id]: { ...val, bank_account_number: e.target.value },
                      }))
                    }
                    placeholder="New Account Number"
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 font-mono text-ink"
                  />
                  <input
                    type="text"
                    required
                    value={val.bank_account_holder}
                    onChange={(e) =>
                      setEdits((prev) => ({
                        ...prev,
                        [pi.id]: { ...val, bank_account_holder: e.target.value },
                      }))
                    }
                    placeholder="Account Holder"
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-ink"
                  />
                </div>
              </div>
            );
          })}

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
              disabled={submitting || failedItems.length === 0}
              className="rounded-lg bg-warning px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {submitting
                ? "Retrying..."
                : `Retry ${failedItems.length} Failed ${failedItems.length === 1 ? "Payout" : "Payouts"}`}
            </button>
          </div>
        </form>
      </div>
  );
}
