"use client";

import type {
  PosSyncBatchSummaryDto,
  PosSyncFailedItemDto,
  PosSyncResolutionAction,
} from "@japra/api-contract";
import { useState } from "react";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface PosSyncResolutionPanelProps {
  batches: PosSyncBatchSummaryDto[];
  failedItems: PosSyncFailedItemDto[];
  canResolve: boolean;
  submitting: boolean;
  onResolveFailedItem: (
    itemId: string,
    payload: {
      resolution_action: PosSyncResolutionAction;
      line_mappings?: Array<{ sku?: string; uom_name?: string }>;
      notes?: string;
    },
  ) => Promise<void>;
}

export function PosSyncResolutionPanel({
  batches,
  failedItems,
  canResolve,
  submitting,
  onResolveFailedItem,
}: PosSyncResolutionPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [skuOverride, setSkuOverride] = useState("");
  const [uomOverride, setUomOverride] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          Antrean Resolusi Struk Gagal Sync ({failedItems.length})
        </h2>
        {failedItems.length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center text-xs text-muted">
            Tidak ada struk offline yang gagal validasi master data.
          </div>
        ) : (
          <div className="space-y-3">
            {failedItems.map((item) => {
              const isOpen = item.item_status === "FAILED_PENDING" || item.item_status === "RESUBMITTED";
              return (
                <div key={item.id} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-ink">{item.receipt_number}</span>
                        <span className="rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 font-mono text-[10px] text-danger-ink">
                          {item.error_code}
                        </span>
                        <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                          {item.item_status}
                        </span>
                      </div>
                      <p className="text-xs text-muted">{item.failure_reason}</p>
                      <p className="font-mono text-[10.5px] text-muted">
                        {item.branch_name ?? item.branch_id} · {item.device_name ?? item.device_id} ·{" "}
                        {formatDateTimeId(item.created_at)}
                        {item.approval_item_id ? ` · Eskalasi Approval TA: ${item.approval_item_id.slice(0, 8)}` : ""}
                      </p>
                    </div>

                    {canResolve && isOpen ? (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void onResolveFailedItem(item.id, { resolution_action: "RETRY_MASTER_SYNC" })}
                          className="rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-ink disabled:opacity-50"
                        >
                          Retry Sync Master Data
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setEditingId(editingId === item.id ? null : item.id)}
                          className="rounded-lg border border-line-strong px-3 py-1.5 text-[11px] font-medium text-ink hover:border-accent"
                        >
                          Edit SKU/UoM &amp; Kirim Ulang
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            void onResolveFailedItem(item.id, {
                              resolution_action: "DISCARD_SUSPENSE",
                              notes: "Buang item & buka Stock Opname ad-hoc",
                            })
                          }
                          className="rounded-lg border border-danger-border px-3 py-1.5 text-[11px] font-medium text-danger-ink hover:bg-danger-soft disabled:opacity-50"
                        >
                          Buang ke Akun Suspense + Opname
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {editingId === item.id ? (
                    <div className="mt-3 grid gap-2 rounded-xl border border-line bg-bg p-3 md:grid-cols-4">
                      <input
                        placeholder="SKU pengganti (opsional)"
                        value={skuOverride}
                        onChange={(e) => setSkuOverride(e.target.value)}
                        className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                      />
                      <input
                        placeholder="UoM pengganti (mis. PCS/BOX)"
                        value={uomOverride}
                        onChange={(e) => setUomOverride(e.target.value)}
                        className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 font-mono text-xs text-ink"
                      />
                      <input
                        placeholder="Catatan resolusi"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          void onResolveFailedItem(item.id, {
                            resolution_action: "EDIT_RESUBMIT",
                            line_mappings: [
                              {
                                ...(skuOverride.trim() ? { sku: skuOverride.trim() } : {}),
                                ...(uomOverride.trim() ? { uom_name: uomOverride.trim() } : {}),
                              },
                            ],
                            notes: notes.trim() || undefined,
                          });
                          setEditingId(null);
                        }}
                        className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-50"
                      >
                        Simpan &amp; Proses Ulang
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-ink">
          Riwayat Durable Inbox Batch ({batches.length})
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Perangkat</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Struk</th>
                <th className="px-4 py-2.5">Diterima</th>
                <th className="px-4 py-2.5">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-2.5 font-medium text-ink">
                    {b.device_name ?? b.device_id.slice(0, 8)} ·{" "}
                    <span className="font-mono text-[10.5px] text-muted">{b.branch_name ?? ""}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-ink">{b.status}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.receipt_count}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted">{formatDateTimeId(b.received_at)}</td>
                  <td className="px-4 py-2.5 text-muted">{b.failed_reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
