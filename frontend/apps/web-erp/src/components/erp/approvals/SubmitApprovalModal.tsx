"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";
import { submitApprovalRequest } from "@/lib/workspace/workspaceClient";

const SUBJECT_TYPES = [
  "PURCHASE_ORDER",
  "SUPPLIER_BILL",
  "SALES_ORDER",
  "CREDIT_NOTE",
  "STOCK_OPNAME",
  "BRANCH_TRANSFER",
  "MANUAL_JOURNAL",
  "BANK_RECONCILIATION",
  "PAYROLL_FINAL",
  "PERIOD_REOPEN",
];

interface SubmitApprovalModalProps {
  selectedBranchId: string;
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSubmitted: () => Promise<void> | void;
}

export function SubmitApprovalModal({
  selectedBranchId,
  onClose,
  onBeforeSubmit,
  onError,
  onSubmitted,
}: SubmitApprovalModalProps) {
  const [isPending, startTransition] = useTransition();
  const [submitType, setSubmitType] = useState("PURCHASE_ORDER");
  const [submitRef, setSubmitRef] = useState("");
  const [submitSummary, setSubmitSummary] = useState("");
  const [submitAmount, setSubmitAmount] = useState("1500000");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await submitApprovalRequest({
        branch_id: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
        subject_type: submitType,
        subject_reference: submitRef.trim() || undefined,
        subject_summary: submitSummary.trim(),
        amount: Number(submitAmount || 0),
        is_payroll_final: submitType === "PAYROLL_FINAL",
        payroll_sub_batch: submitType === "PAYROLL_FINAL" ? "REGULAR" : undefined,
        is_period_reopen: submitType === "PERIOD_REOPEN",
      });
      if (!res.ok) {
        onError(res.data, "Gagal mengajukan dokumen persetujuan.");
        return;
      }
      await onSubmitted();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay-backdrop)] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink">Ajukan Dokumen Persetujuan</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted hover:bg-surface-2"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-ink">Jenis Transaksi</label>
            <select
              value={submitType}
              onChange={(e) => setSubmitType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
            >
              {SUBJECT_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-ink">Nomor Referensi (opsional)</label>
            <input
              type="text"
              value={submitRef}
              onChange={(e) => setSubmitRef(e.target.value)}
              placeholder="PO-2026-0099"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">Nominal (IDR)</label>
            <input
              type="number"
              min={0}
              required
              value={submitAmount}
              onChange={(e) => setSubmitAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
            />
          </div>

          <div>
            <label className="block font-medium text-ink">Ringkasan Dokumen</label>
            <textarea
              rows={2}
              required
              value={submitSummary}
              onChange={(e) => setSubmitSummary(e.target.value)}
              placeholder="Pembelian stok operasional cabang..."
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-9 rounded-lg border border-line px-3.5 text-xs font-medium text-ink"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? "Mengirim..." : "Kirim ke Inbox"}
          </button>
        </div>
      </form>
    </div>
  );
}
