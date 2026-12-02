"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface TransferReceiveFormProps {
  transfer: BranchTransferDto;
  submitting: boolean;
  onReceive: (
    transferId: string,
    payload: {
      shortage_resolution?: "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF";
      over_receive_resolution?: "RETURN_EXCESS" | "ACCEPT_EXCESS";
      lines: Array<{ line_id: string; received_qty: number }>;
    },
  ) => Promise<boolean>;
  onDone: () => void;
}

export function TransferReceiveForm({
  transfer,
  submitting,
  onReceive,
  onDone,
}: TransferReceiveFormProps) {
  const [qtyMap, setQtyMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(transfer.lines.map((l) => [l.id, String(l.dispatched_qty)])),
  );
  const [shortageRes, setShortageRes] = useState<
    "ESCALATE_SHORTAGE" | "LOGISTICS_CLAIM" | "SHRINKAGE_WRITE_OFF"
  >("LOGISTICS_CLAIM");
  const [overRes, setOverRes] = useState<"RETURN_EXCESS" | "ACCEPT_EXCESS">("RETURN_EXCESS");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onReceive(transfer.id, {
      shortage_resolution: shortageRes,
      over_receive_resolution: overRes,
      lines: transfer.lines.map((l) => ({
        line_id: l.id,
        received_qty: Number(qtyMap[l.id] ?? l.dispatched_qty) || 0,
      })),
    });
    if (ok) {
      onDone();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-3 rounded-xl border border-line-strong bg-bg/70 p-4"
    >
      <p className="text-xs font-semibold text-ink">Confirm Destination Receipt</p>
      {transfer.lines.map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-3 text-xs">
          <span>
            {l.sku} (Dispatched: {l.dispatched_qty})
          </span>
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
            className="w-28 text-right text-xs"
          />
        </div>
      ))}
      <div className="grid gap-2.5 sm:grid-cols-2">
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
      <div className="flex justify-end">
        <ErpButton type="submit" size="sm" disabled={submitting}>
          Confirm Receipt
        </ErpButton>
      </div>
    </form>
  );
}