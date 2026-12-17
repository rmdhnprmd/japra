"use client";

import type { BranchTransferDto, WarehouseBinRecord } from "@japra/api-contract";
import { useEffect, useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { fetchWarehouseBins } from "@/lib/workspace/workspaceClient";

export type TransferReceivePayload = {
  shortage_resolution?: "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF";
  over_receive_resolution?: "RETURN_EXCESS" | "ACCEPT_EXCESS";
  lines: Array<{ line_id: string; received_qty: number; bin_id?: string | null }>;
};

interface TransferReceiveFormProps {
  transfer: BranchTransferDto;
  submitting: boolean;
  onReceive: (transferId: string, payload: TransferReceivePayload) => Promise<boolean>;
  onDone: () => void;
  onCancel?: () => void;
}

export function TransferReceiveForm({
  transfer,
  submitting,
  onReceive,
  onDone,
  onCancel,
}: TransferReceiveFormProps) {
  const [qtyMap, setQtyMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(transfer.lines.map((l) => [l.id, String(l.dispatched_qty)])),
  );
  const [binIdMap, setBinIdMap] = useState<Record<string, string>>({});
  const [destBins, setDestBins] = useState<WarehouseBinRecord[]>([]);
  const [shortageRes, setShortageRes] = useState<
    "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF"
  >("LOGISTICS_CLAIM");
  const [overRes, setOverRes] = useState<"RETURN_EXCESS" | "ACCEPT_EXCESS">("RETURN_EXCESS");

  useEffect(() => {
    let active = true;
    fetchWarehouseBins(transfer.destination_branch_id)
      .then((res) => {
        if (active) setDestBins((res.bins ?? []).filter((b) => b.is_active));
      })
      .catch(() => {
        if (active) setDestBins([]);
      });
    return () => {
      active = false;
    };
  }, [transfer.destination_branch_id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onReceive(transfer.id, {
      shortage_resolution: shortageRes,
      over_receive_resolution: overRes,
      lines: transfer.lines.map((l) => ({
        line_id: l.id,
        received_qty: Number(qtyMap[l.id] ?? l.dispatched_qty) || 0,
        bin_id: binIdMap[l.id]?.trim() || undefined,
      })),
    });
    if (ok) {
      onDone();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/70 pb-2.5">
        <p className="text-xs font-semibold tracking-tight text-ink">
          Confirm Destination Receipt
        </p>
        <p className="font-mono text-[11px] text-muted">{transfer.transfer_number}</p>
      </div>

      <div className="divide-y divide-line/60">
        {transfer.lines.map((l) => (
          <div
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 text-xs"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">
                <span className="font-mono text-[11px] font-semibold text-accent">
                  {l.sku ?? "—"}
                </span>
                {l.product_name ? (
                  <span className="ml-2 text-ink">{l.product_name}</span>
                ) : null}
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-muted">
                Dispatched: {l.dispatched_qty}
                {l.base_uom ? ` ${l.base_uom}` : ""}
                {l.batch_number ? ` · Batch ${l.batch_number}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {destBins.length > 0 ? (
                <ErpSelect
                  aria-label={`Destination bin for ${l.sku ?? l.id}`}
                  sizeVariant="compact"
                  noMargin
                  value={binIdMap[l.id] ?? ""}
                  onChange={(e) =>
                    setBinIdMap((prev) => ({ ...prev, [l.id]: e.target.value }))
                  }
                  className="h-8 w-44 text-xs"
                >
                  <option value="">Select dest bin...</option>
                  {destBins.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bin_code} — {b.name}
                    </option>
                  ))}
                </ErpSelect>
              ) : null}
              <ErpInput
                id={`trf-recv-qty-${l.id}`}
                name={`received_qty_${l.id}`}
                noMargin
                mono
                sizeVariant="compact"
                aria-label={`Received quantity for ${l.sku ?? l.id}`}
                type="number"
                min="0"
                step="0.01"
                autoComplete="off"
                value={qtyMap[l.id] ?? String(l.dispatched_qty)}
                onChange={(e) => setQtyMap((prev) => ({ ...prev, [l.id]: e.target.value }))}
                className="w-28 text-right text-xs tabular-nums"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField
          htmlFor={`trf-shortage-res-${transfer.id}`}
          label="Shortage Resolution"
          size="compact"
          labelTone="muted"
        >
          <ErpSelect
            id={`trf-shortage-res-${transfer.id}`}
            name={`shortage_resolution_${transfer.id}`}
            sizeVariant="compact"
            value={shortageRes}
            onChange={(e) =>
              setShortageRes(
                e.target.value as "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF",
              )
            }
            className="text-xs"
          >
            <option value="LOGISTICS_CLAIM">Shortage: Logistics Claim (1140)</option>
            <option value="SHRINKAGE_WRITE_OFF">Shortage: Shrinkage Write-Off (5103)</option>
            <option value="ESCALATE_SHORTAGE">Shortage: Escalate Dispute</option>
          </ErpSelect>
        </ErpFormField>
        <ErpFormField
          htmlFor={`trf-over-res-${transfer.id}`}
          label="Over-Received Resolution"
          size="compact"
          labelTone="muted"
        >
          <ErpSelect
            id={`trf-over-res-${transfer.id}`}
            name={`over_receive_resolution_${transfer.id}`}
            sizeVariant="compact"
            value={overRes}
            onChange={(e) => setOverRes(e.target.value as "RETURN_EXCESS" | "ACCEPT_EXCESS")}
            className="text-xs"
          >
            <option value="RETURN_EXCESS">Over-Received: Return Excess</option>
            <option value="ACCEPT_EXCESS">Over-Received: Accept Excess</option>
          </ErpSelect>
        </ErpFormField>
      </div>
      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onCancel}
          >
            Cancel
          </ErpButton>
        ) : null}
        <ErpButton type="submit" size="sm" disabled={submitting}>
          Confirm Receipt
        </ErpButton>
      </div>
    </form>
  );
}