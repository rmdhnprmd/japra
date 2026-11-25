"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { useState } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface TransfersTableProps {
  transfers: BranchTransferDto[];
  canMutate: boolean;
  submitting: boolean;
  onDispatch: (transferId: string) => Promise<void>;
  onReceive: (
    transferId: string,
    payload: {
      shortage_resolution?: "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF";
      over_receive_resolution?: "RETURN_EXCESS" | "ACCEPT_EXCESS";
      lines: Array<{ line_id: string; received_qty: number }>;
    },
  ) => Promise<void>;
}

export function TransfersTable({
  transfers,
  canMutate,
  submitting,
  onDispatch,
  onReceive,
}: TransfersTableProps) {
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [shortageRes, setShortageRes] = useState<"ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF">(
    "LOGISTICS_CLAIM",
  );
  const [overRes, setOverRes] = useState<"RETURN_EXCESS" | "ACCEPT_EXCESS">("RETURN_EXCESS");

  if (transfers.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No branch transfers found.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {transfers.map((t) => (
        <div key={t.id} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-accent">
                {t.transfer_number} · {t.transfer_scope}
              </p>
              <p className="text-xs text-ink">
                {t.origin_branch_name ?? "Origin"} → {t.destination_branch_name ?? "Destination"}
              </p>
              <p className="text-[11px] text-muted">Created {formatDateTimeId(t.created_at)}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                {t.status}
              </span>
              {canMutate && t.status === "DRAFT" ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onDispatch(t.id)}
                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
                >
                  Dispatch
                </button>
              ) : null}
              {canMutate && t.status === "IN_TRANSIT" ? (
                <button
                  type="button"
                  onClick={() => {
                    const initial: Record<string, string> = {};
                    t.lines.forEach((l) => {
                      initial[l.id] = String(l.dispatched_qty);
                    });
                    setQtyMap(initial);
                    setReceivingId(receivingId === t.id ? null : t.id);
                  }}
                  className="rounded-lg border border-line-strong bg-bg px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
                >
                  {receivingId === t.id ? "Cancel Receive" : "Receive"}
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-3 space-y-1.5 text-xs">
            {t.lines.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg/60 px-3 py-2">
                <span>
                  <span className="font-mono text-accent">{l.sku}</span> {l.product_name}
                </span>
                <span className="font-mono text-[11px] text-muted">
                  Req: {l.requested_qty} · Sent: {l.dispatched_qty} · Rcvd: {l.received_qty} · Cost:{" "}
                  {formatIdr(l.unit_cost_snapshot)}
                </span>
              </div>
            ))}
          </div>

          {receivingId === t.id ? (
            <div className="mt-3 space-y-3 rounded-xl border border-line-strong bg-bg/70 p-3">
              <p className="text-xs font-semibold text-ink">Confirm Destination Receipt</p>
              {t.lines.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-3 text-xs">
                  <span>{l.sku} (Dispatched: {l.dispatched_qty})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={qtyMap[l.id] ?? String(l.dispatched_qty)}
                    onChange={(e) => setQtyMap((prev) => ({ ...prev, [l.id]: e.target.value }))}
                    className="w-28 rounded-lg border border-line-strong bg-bg px-2 py-1 text-right font-mono text-xs text-ink"
                  />
                </div>
              ))}
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={shortageRes}
                  onChange={(e) =>
                    setShortageRes(
                      e.target.value as "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF",
                    )
                  }
                  className="rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="LOGISTICS_CLAIM">Shortage: Logistics Claim (1140)</option>
                  <option value="SHRINKAGE_WRITE_OFF">Shortage: Shrinkage Write-Off (5103)</option>
                  <option value="ESCALATE_SHORTAGE">Shortage: Escalate Dispute</option>
                </select>
                <select
                  value={overRes}
                  onChange={(e) => setOverRes(e.target.value as "RETURN_EXCESS" | "ACCEPT_EXCESS")}
                  className="rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
                >
                  <option value="RETURN_EXCESS">Over-Received: Return Excess</option>
                  <option value="ACCEPT_EXCESS">Over-Received: Accept Excess</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    await onReceive(t.id, {
                      shortage_resolution: shortageRes,
                      over_receive_resolution: overRes,
                      lines: t.lines.map((l) => ({
                        line_id: l.id,
                        received_qty: Number(qtyMap[l.id] ?? l.dispatched_qty) || 0,
                      })),
                    });
                    setReceivingId(null);
                  }}
                  className="rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
                >
                  Confirm Receipt
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
