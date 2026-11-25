"use client";

import type { ProductDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface BranchOption {
  id: string;
  name: string;
  code: string;
  unitName: string;
}

interface TransferFormCardProps {
  branches: BranchOption[];
  products: ProductDto[];
  submitting: boolean;
  onCreate: (payload: {
    destination_branch_id: string;
    transfer_scope: "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";
    bap_attachment_key?: string;
    notes?: string;
    lines: Array<{ product_id: string; requested_qty: number }>;
  }) => Promise<boolean>;
}

export function TransferFormCard({ branches, products, submitting, onCreate }: TransferFormCardProps) {
  const [destBranchId, setDestBranchId] = useState("");
  const [scope, setScope] = useState<"INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION">(
    "INTERNAL_UNIT",
  );
  const [bapKey, setBapKey] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!destBranchId || !productId) return;

    const ok = await onCreate({
      destination_branch_id: destBranchId,
      transfer_scope: scope,
      bap_attachment_key: bapKey.trim() || undefined,
      notes: notes.trim() || undefined,
      lines: [{ product_id: productId, requested_qty: Number(qty) || 1 }],
    });
    if (ok) {
      setQty("1");
      setNotes("");
      setBapKey("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Create Branch Transfer (0% Markup)</h2>
      <p className="mt-0.5 text-xs text-muted">
        Inter-branch transfers clear at origin Moving Average Cost via Due To / Due From accounts.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <select
          required
          value={destBranchId}
          onChange={(e) => setDestBranchId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Destination branch...</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.unitName} &gt; {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          value={scope}
          onChange={(e) =>
            setScope(e.target.value as "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION")
          }
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="INTERNAL_UNIT">Internal Unit Transfer</option>
          <option value="INTER_UNIT_REQUISITION">Inter-Unit Requisition (Business+)</option>
          <option value="EMERGENCY_RELOCATION">Emergency Relocation (+ BAP)</option>
        </select>

        <select
          required
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="">Select product...</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </select>

        <input
          type="number"
          min="0.01"
          step="1"
          required
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          placeholder="Qty"
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />

        {scope === "EMERGENCY_RELOCATION" ? (
          <input
            required
            placeholder="BAP attachment reference key"
            value={bapKey}
            onChange={(e) => setBapKey(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink sm:col-span-2"
          />
        ) : null}

        <input
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink sm:col-span-2"
        />
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Creating..." : "Create Transfer"}
        </button>
      </div>
    </form>
  );
}
