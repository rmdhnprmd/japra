"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface GrnFormCardProps {
  receivableOrders: PurchaseOrderDto[];
  submitting: boolean;
  onRecord: (payload: {
    purchase_order_id: string;
    vendor_delivery_no?: string;
    notes?: string;
    lines: Array<{ purchase_order_line_id: string; received_qty: number; damaged_qty?: number }>;
  }) => Promise<boolean>;
}

export function GrnFormCard({ receivableOrders, submitting, onRecord }: GrnFormCardProps) {
  const [selectedPoId, setSelectedPoId] = useState("");
  const [deliveryNo, setDeliveryNo] = useState("");
  const [notes, setNotes] = useState("");
  const [goodQtyMap, setGoodQtyMap] = useState<Record<string, string>>({});
  const [damagedQtyMap, setDamagedQtyMap] = useState<Record<string, string>>({});

  const selectedPo = receivableOrders.find((po) => po.id === selectedPoId) ?? null;

  function handleSelectPo(poId: string) {
    setSelectedPoId(poId);
    const po = receivableOrders.find((item) => item.id === poId);
    if (!po) return;
    const good: Record<string, string> = {};
    const damaged: Record<string, string> = {};
    po.lines.forEach((line) => {
      good[line.id] = String(line.remaining_qty);
      damaged[line.id] = "0";
    });
    setGoodQtyMap(good);
    setDamagedQtyMap(damaged);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedPo) return;

    const ok = await onRecord({
      purchase_order_id: selectedPo.id,
      vendor_delivery_no: deliveryNo.trim() || undefined,
      notes: notes.trim() || undefined,
      lines: selectedPo.lines.map((line) => ({
        purchase_order_line_id: line.id,
        received_qty: Number(goodQtyMap[line.id] ?? 0) || 0,
        damaged_qty: Number(damagedQtyMap[line.id] ?? 0) || 0,
      })),
    });

    if (ok) {
      setSelectedPoId("");
      setDeliveryNo("");
      setNotes("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Record Physical Goods Received (GRN)</h2>
      <p className="mt-0.5 text-xs text-muted">
        Only APPROVED or PARTIALLY_RECEIVED POs are eligible. Anti-Self-GRN SoD and Over-Received guards are enforced server-side.
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <select
          required
          value={selectedPoId}
          onChange={(e) => handleSelectPo(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select approved PO...</option>
          {receivableOrders.map((po) => (
            <option key={po.id} value={po.id}>
              {po.po_number} — {po.supplier_name} ({po.status})
            </option>
          ))}
        </select>

        <input
          placeholder="Vendor Delivery Note / Surat Jalan No."
          value={deliveryNo}
          onChange={(e) => setDeliveryNo(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        <input
          placeholder="Warehouse notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>

      {selectedPo ? (
        <div className="mt-3 space-y-2 rounded-xl border border-line bg-bg/60 p-3">
          {selectedPo.lines.map((line) => (
            <div key={line.id} className="grid items-center gap-2 text-xs sm:grid-cols-4">
              <div className="sm:col-span-2">
                <span className="font-mono text-accent">{line.sku}</span> {line.product_name}
                <p className="text-[10.5px] text-muted">
                  Open remaining: {line.remaining_qty} {line.uom_name}
                </p>
              </div>
              <label className="flex flex-col text-[10.5px] text-muted">
                Good Qty
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={goodQtyMap[line.id] ?? "0"}
                  onChange={(e) => setGoodQtyMap((p) => ({ ...p, [line.id]: e.target.value }))}
                  className="mt-0.5 rounded-lg border border-line-strong bg-bg px-2 py-1 font-mono text-xs text-ink"
                />
              </label>
              <label className="flex flex-col text-[10.5px] text-muted">
                Damaged / RTV
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={damagedQtyMap[line.id] ?? "0"}
                  onChange={(e) => setDamagedQtyMap((p) => ({ ...p, [line.id]: e.target.value }))}
                  className="mt-0.5 rounded-lg border border-line-strong bg-bg px-2 py-1 font-mono text-xs text-ink"
                />
              </label>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting || !selectedPo}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Posting GRN..." : "Post GRN & Update Stock"}
        </button>
      </div>
    </form>
  );
}
