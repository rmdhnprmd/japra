"use client";

import type { ProductDto, StockOpnameDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface OpnameWorkspaceProps {
  opnames: StockOpnameDto[];
  products: ProductDto[];
  canMutate: boolean;
  submitting: boolean;
  onStart: (notes: string) => Promise<void>;
  onRecordLine: (opnameId: string, productId: string, countedQty: number) => Promise<void>;
  onSubmit: (opnameId: string) => Promise<void>;
}

interface OpnameSessionCardProps {
  opname: StockOpnameDto;
  products: ProductDto[];
  canMutate: boolean;
  submitting: boolean;
  onRecordLine: (opnameId: string, productId: string, countedQty: number) => Promise<void>;
  onSubmit: (opnameId: string) => Promise<void>;
}

function OpnameSessionCard({
  opname,
  products,
  canMutate,
  submitting,
  onRecordLine,
  onSubmit,
}: OpnameSessionCardProps) {
  const [selectedProductId, setSelectedProductId] = useState("");
  const [countedQty, setCountedQty] = useState("0");

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-xs font-semibold text-accent">{opname.opname_number}</p>
          <p className="text-xs text-muted">
            {opname.branch_name ?? "Branch"} · Started {formatDateTimeId(opname.started_at)} · By{" "}
            {opname.created_by_name ?? "Staff"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
            {opname.status}
          </span>
          {canMutate && opname.status === "IN_PROGRESS" ? (
            <button
              type="button"
              disabled={submitting || opname.lines.length === 0}
              onClick={() => onSubmit(opname.id)}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
            >
              Submit for Approval
            </button>
          ) : null}
        </div>
      </div>

      {canMutate && opname.status === "IN_PROGRESS" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg/60 p-3">
          <select
            id={`opname-sku-${opname.id}`}
            name={`opname_sku_${opname.id}`}
            aria-label={`Select SKU to count for ${opname.opname_number}`}
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="min-w-52 flex-1 rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="">Select SKU to count...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
          <input
            id={`opname-qty-${opname.id}`}
            name={`opname_qty_${opname.id}`}
            aria-label={`Counted quantity for ${opname.opname_number}`}
            type="number"
            min="0"
            step="0.01"
            autoComplete="off"
            value={countedQty}
            onChange={(e) => setCountedQty(e.target.value)}
            className="w-28 rounded-lg border border-line-strong bg-bg px-2.5 py-1.5 text-xs text-ink"
            placeholder="Counted"
          />
          <button
            type="button"
            disabled={submitting || !selectedProductId}
            onClick={() => onRecordLine(opname.id, selectedProductId, Number(countedQty) || 0)}
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2 disabled:opacity-50"
          >
            Record Count
          </button>
        </div>
      ) : null}

      {opname.lines.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line font-mono text-[10px] uppercase text-muted">
              <tr>
                <th className="py-2 pr-3">SKU</th>
                <th className="py-2 pr-3 text-right">Snapshot</th>
                <th className="py-2 pr-3 text-right">Counted</th>
                <th className="py-2 pr-3 text-right">Variance</th>
                <th className="py-2 text-right">Est. Value Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {opname.lines.map((line) => (
                <tr key={line.id}>
                  <td className="py-2 pr-3">
                    <span className="font-mono text-accent">{line.sku}</span>{" "}
                    <span className="text-ink">{line.product_name}</span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">{line.counted_at_snapshot_qty}</td>
                  <td className="py-2 pr-3 text-right font-mono font-semibold">{line.counted_qty}</td>
                  <td
                    className={`py-2 pr-3 text-right font-mono font-semibold ${
                      line.adjustment_variance < 0 ? "text-danger-ink" : "text-[var(--tint-ink-mint)]"
                    }`}
                  >
                    {line.adjustment_variance > 0
                      ? `+${line.adjustment_variance}`
                      : line.adjustment_variance}
                  </td>
                  <td className="py-2 text-right font-mono">{formatIdr(line.variance_value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

export function OpnameWorkspace({
  opnames,
  products,
  canMutate,
  submitting,
  onStart,
  onRecordLine,
  onSubmit,
}: OpnameWorkspaceProps) {
  const [notes, setNotes] = useState("");

  async function handleStart(e: FormEvent) {
    e.preventDefault();
    await onStart(notes.trim());
    setNotes("");
  }

  return (
    <div className="space-y-4">
      {canMutate ? (
        <form onSubmit={handleStart} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <input
            id="opname-session-notes"
            name="opname_notes"
            aria-label="Opname session notes"
            autoComplete="off"
            placeholder="Opname session notes (e.g. Monthly cycle count)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-w-64 flex-1 rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
          >
            Start Stock Opname
          </button>
        </form>
      ) : null}

      {opnames.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          No stock opname sessions found.
        </div>
      ) : (
        <div className="space-y-3">
          {opnames.map((opname) => (
            <OpnameSessionCard
              key={opname.id}
              opname={opname}
              products={products}
              canMutate={canMutate}
              submitting={submitting}
              onRecordLine={onRecordLine}
              onSubmit={onSubmit}
            />
          ))}
        </div>
      )}
    </div>
  );
}
