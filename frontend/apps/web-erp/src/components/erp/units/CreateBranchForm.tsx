"use client";

import type { BusinessUnitSummaryDto } from "@japra/api-contract";
import { MapPin, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { createBranch } from "@/lib/workspace/workspaceClient";

const TIMEZONES = [
  { value: "Asia/Jakarta", label: "WIB — Asia/Jakarta" },
  { value: "Asia/Makassar", label: "WITA — Asia/Makassar" },
  { value: "Asia/Jayapura", label: "WIT — Asia/Jayapura" },
];

interface CreateBranchFormProps {
  activeUnits: BusinessUnitSummaryDto[];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: () => Promise<void> | void;
}

export function CreateBranchForm({
  activeUnits,
  onBeforeSubmit,
  onError,
  onCreated,
}: CreateBranchFormProps) {
  const [isPending, startTransition] = useTransition();
  const [branchUnitId, setBranchUnitId] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [branchTimezone, setBranchTimezone] = useState("Asia/Jakarta");
  const [branchTaxScheme, setBranchTaxScheme] = useState("PPN");
  const [branchAddress, setBranchAddress] = useState("");

  const effectiveUnitId = branchUnitId || activeUnits[0]?.id || "";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await createBranch({
        business_unit_id: effectiveUnitId,
        code: branchCode,
        name: branchName,
        timezone: branchTimezone,
        tax_scheme: branchTaxScheme,
        address: branchAddress || undefined,
      });
      if (!res.ok) {
        onError(res.data, "Failed to add branch.");
        return;
      }
      setBranchCode("");
      setBranchName("");
      setBranchAddress("");
      await onCreated();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <MapPin className="size-4 text-accent" aria-hidden />
        <span>Add New Branch</span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Business Unit</label>
          <select
            required
            value={effectiveUnitId}
            onChange={(e) => setBranchUnitId(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            <option value="">Select a business unit...</option>
            {activeUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name} ({unit.unit_type})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Branch Code</label>
          <input
            type="text"
            required
            value={branchCode}
            onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
            placeholder="JKT-02"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Branch Name</label>
          <input
            type="text"
            required
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
            placeholder="Kemang Branch"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Timezone</label>
          <select
            value={branchTimezone}
            onChange={(e) => setBranchTimezone(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Tax Scheme</label>
          <select
            value={branchTaxScheme}
            onChange={(e) => setBranchTaxScheme(e.target.value)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            <option value="PPN">PPN</option>
            <option value="PB1">PB1 (Restaurant/Hospitality)</option>
            <option value="NONE">Tax-Exempt</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Address (Optional)</label>
          <input
            type="text"
            value={branchAddress}
            onChange={(e) => setBranchAddress(e.target.value)}
            placeholder="Jl. Kemang Raya No. 10"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={isPending || !effectiveUnitId}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        <Plus className="size-3.5" aria-hidden />
        <span>Save Branch</span>
      </button>
    </form>
  );
}
