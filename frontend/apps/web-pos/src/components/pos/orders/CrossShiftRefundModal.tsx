"use client";

import type { PosReturnCondition } from "@japra/api-contract";
import { PosAlert, PosButton, PosInput, PosModal, PosModalHeader, PosSelect } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import { extractPosApiError, submitCrossShiftRefundOnline, type PosCredentials } from "@/lib/pos/posApiClient";
import { RotateCcw } from "lucide-react";
import { useState, type FormEvent } from "react";

interface CrossShiftRefundModalProps {
  order: OfflineOrderRecord | null;
  credentials: PosCredentials;
  onClose: () => void;
  onSuccess: (refundNumber: string) => void;
}

export function CrossShiftRefundModal({
  order,
  credentials,
  onClose,
  onSuccess,
}: CrossShiftRefundModalProps) {
  const m = usePosMessages();
  const [refundMethod, setRefundMethod] = useState<"CASH" | "XENDIT_REFUND" | "BANK_TRANSFER">(
    order?.payment_method === "QRIS" ? "XENDIT_REFUND" : "CASH",
  );
  const [reason, setReason] = useState("");
  const [condByLine, setCondByLine] = useState<Record<string, PosReturnCondition>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setReason("");
    setCondByLine({});
    setError(null);
    setBusy(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!order) return;
    setBusy(true);
    setError(null);

    const res = await submitCrossShiftRefundOnline(credentials, {
      pos_order_id: order.id,
      refund_method: refundMethod,
      reason: reason.trim(),
      lines: order.lines.map((l) => ({
        pos_order_line_id: l.id,
        qty: l.qty,
        return_condition: condByLine[l.id] ?? "AVAILABLE_STOCK",
      })),
    });
    setBusy(false);

    if (!res.ok) {
      setError(extractPosApiError(res.data, "Pengajuan retur ditolak server."));
      return;
    }

    onSuccess(res.data.data.refund_number);
    resetForm();
  }

  return (
    <PosModal
      open={Boolean(order)}
      onClose={onClose}
      onExited={resetForm}
      ariaLabel="Ajukan retur lintas shift"
      maxWidthClassName="max-w-lg"
    >
      {order ? (
        <div>
          <PosModalHeader
            icon={<RotateCcw className="size-4" aria-hidden />}
            tone="accent"
            title="Retur Lintas Shift"
            subtitle={order.receipt_number}
            subtitleMono
            onClose={onClose}
            closeAriaLabel="Tutup dialog retur"
          />

          {error ? (
            <PosAlert tone="danger" className="mt-3">
              {error}
            </PosAlert>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-ink">Kondisi Barang Retur per Item</p>
              <div className="divide-y divide-line rounded-xl border border-line bg-bg px-3">
                {order.lines.map((line) => (
                  <div
                    key={line.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <span className="font-medium text-ink">
                      {line.product_name ?? line.sku}{" "}
                      <span className="font-mono text-muted">
                        ({line.qty} {line.uom_name})
                      </span>
                    </span>
                    <select
                      aria-label={`Kondisi barang ${line.product_name ?? line.sku}`}
                      value={condByLine[line.id] ?? "AVAILABLE_STOCK"}
                      onChange={(e) =>
                        setCondByLine((prev) => ({
                          ...prev,
                          [line.id]: e.target.value as PosReturnCondition,
                        }))
                      }
                      className="h-9 rounded-lg border border-line-strong bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      <option value="AVAILABLE_STOCK">Layak Jual (Stok Tersedia)</option>
                      <option value="DAMAGED_QUARANTINE">Rusak / Masuk Karantina</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <PosSelect
              label="Metode Pengembalian Dana"
              value={refundMethod}
              onChange={(e) =>
                setRefundMethod(e.target.value as "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER")
              }
            >
              <option value="CASH">Tunai dari Laci Kas</option>
              <option value="XENDIT_REFUND">Refund Otomatis Xendit</option>
              <option value="BANK_TRANSFER">Transfer Bank Manual</option>
            </PosSelect>

            <PosInput
              label="Alasan Retur (minimal 5 karakter)"
              required
              placeholder="Contoh: Kemasan produk bocor saat diterima"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <div className="flex gap-2 pt-1">
              <PosButton variant="secondary" size="md" onClick={onClose} className="flex-1">
                {m.pos.common.cancel}
              </PosButton>
              <PosButton
                type="submit"
                variant="primary"
                size="md"
                loading={busy}
                disabled={reason.trim().length < 5}
                className="flex-1"
              >
                Kirim ke Persetujuan Admin
              </PosButton>
            </div>
          </form>
        </div>
      ) : null}
    </PosModal>
  );
}
