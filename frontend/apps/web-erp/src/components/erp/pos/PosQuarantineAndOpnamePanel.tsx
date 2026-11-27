"use client";

import type {
  PosDeviceDto,
  PosOpnameReviewDto,
  PosQuarantinedBatchDto,
  PosQuarantineDecision,
} from "@japra/api-contract";
import { Upload } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface PosQuarantineAndOpnamePanelProps {
  devices: PosDeviceDto[];
  batches: PosQuarantinedBatchDto[];
  opnameReviews: PosOpnameReviewDto[];
  canImportBackup: boolean;
  canReconcileQuarantine: boolean;
  canReconcileOpname: boolean;
  submitting: boolean;
  onImportBackup: (payload: { device_id: string; backup_content: string; notes?: string }) => Promise<void>;
  onReconcileQuarantine: (
    batchId: string,
    payload: { decision: PosQuarantineDecision; notes?: string },
  ) => Promise<void>;
  onResolveOpnameReview: (
    reviewId: string,
    payload: { decision: "ACCEPTED_NET_ZERO" | "ADJUSTMENT_POSTED"; notes?: string },
  ) => Promise<void>;
}

export function PosQuarantineAndOpnamePanel({
  devices,
  batches,
  opnameReviews,
  canImportBackup,
  canReconcileQuarantine,
  canReconcileOpname,
  submitting,
  onImportBackup,
  onReconcileQuarantine,
  onResolveOpnameReview,
}: PosQuarantineAndOpnamePanelProps) {
  const [deviceId, setDeviceId] = useState(devices[0]?.id ?? "");
  const [backupContent, setBackupContent] = useState("");
  const [notes, setNotes] = useState("");

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBackupContent(text);
  }

  async function handleImportSubmit(e: FormEvent) {
    e.preventDefault();
    const targetDevice = deviceId || devices[0]?.id || "";
    if (!targetDevice || !backupContent.trim()) return;
    await onImportBackup({
      device_id: targetDevice,
      backup_content: backupContent.trim(),
      notes: notes.trim() || undefined,
    });
    setBackupContent("");
    setNotes("");
  }

  return (
    <div className="space-y-6">
      {canImportBackup ? (
        <form onSubmit={handleImportSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Import Emergency Recovery File (.japra-pos-backup)
              </h2>
              <p className="text-xs text-muted">
                Decrypt AES-256-GCM + RSA-OAEP envelopes and verify device ECDSA P-256 signatures (remains accessible during Hard Suspension).
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-medium text-ink hover:border-accent">
              <Upload className="size-3.5" aria-hidden />
              <span>Choose .japra-pos-backup File</span>
              <input type="file" accept=".japra-pos-backup,.json" onChange={(e) => void handleFileSelect(e)} className="hidden" />
            </label>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <select
              required
              value={deviceId || devices[0]?.id || ""}
              onChange={(e) => setDeviceId(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.device_name} ({d.branch_code ?? d.branch_name}) · {d.status}
                </option>
              ))}
            </select>
            <input
              placeholder="Recovery import notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
            />
          </div>

          <textarea
            rows={4}
            required
            placeholder='Paste encrypted .japra-pos-backup JSON envelope here...'
            value={backupContent}
            onChange={(e) => setBackupContent(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-[11px] text-ink"
          />

          <button
            type="submit"
            disabled={submitting || !backupContent.trim()}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
          >
            Decrypt &amp; Import to Quarantine
          </button>
        </form>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          Quarantined Transaction Batches ({batches.length})
        </h2>
        {batches.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center text-xs text-muted">
            No quarantined batches from lost devices or stale offline transactions (&gt;30 days).
          </div>
        ) : (
          <div className="space-y-3">
            {batches.map((b) => (
              <div key={b.id} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink">
                        QRN-{b.quarantine_batch_id.slice(0, 8)}
                      </span>
                      <span className="rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10px] text-danger-ink">
                        {b.reason_code}
                      </span>
                      <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                        {b.status}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-muted tabular-nums">
                      {b.device?.device_name ?? "Terminal"} · {b.receipt_count}{" "}
                      {b.receipt_count === 1 ? "receipt" : "receipts"} · Total {formatIdr(b.total_amount)} ·{" "}
                      {formatDateTimeId(b.created_at)}
                    </p>
                  </div>

                  {canReconcileQuarantine && b.status === "PENDING_REVIEW" ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void onReconcileQuarantine(b.id, { decision: "FORCE_COMMIT_TO_ACTIVE_LEDGER" })
                        }
                        className="rounded-lg bg-ink px-3 py-1.5 text-[11px] font-semibold text-bg disabled:opacity-50"
                      >
                        Commit to Active Ledger
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void onReconcileQuarantine(b.id, { decision: "RECONCILE_WITH_ADJUSTMENT" })
                        }
                        className="rounded-lg border border-line-strong px-3 py-1.5 text-[11px] font-medium text-ink"
                      >
                        Commit with Adjustment
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void onReconcileQuarantine(b.id, { decision: "REJECT_AND_WRITE_OFF" })
                        }
                        className="rounded-lg border border-danger-border px-3 py-1.5 text-[11px] font-medium text-danger-ink"
                      >
                        Reject &amp; Write Off
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          Offline Sales vs. Stock Opname Conflicts ({opnameReviews.length})
        </h2>
        {opnameReviews.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center text-xs text-muted">
            No offline sales conflict with Stock Opname sessions.
          </div>
        ) : (
          <div className="space-y-3">
            {opnameReviews.map((rev) => (
              <div key={rev.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-ink">
                    {rev.opname?.opname_number ?? "OPNAME"} · {rev.product?.name ?? "Product"} ({rev.product?.sku ?? ""})
                  </p>
                  <p className="font-mono text-[11px] text-muted tabular-nums">
                    Receipt: {rev.order?.receipt_number ?? "—"} · Qty Delta: {rev.offline_qty_delta} {rev.product?.base_uom ?? ""} ·{" "}
                    Status: {rev.status}
                  </p>
                </div>

                {canReconcileOpname && rev.status === "PENDING_REVIEW" ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void onResolveOpnameReview(rev.id, { decision: "ACCEPTED_NET_ZERO" })}
                      className="rounded-lg border border-line-strong px-3 py-1.5 text-[11px] font-medium text-ink"
                    >
                      Accept (Net Zero)
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void onResolveOpnameReview(rev.id, { decision: "ADJUSTMENT_POSTED" })}
                      className="rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-ink"
                    >
                      Post Shrinkage Journal
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
