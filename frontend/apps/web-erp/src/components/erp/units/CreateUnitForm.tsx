"use client";

import type { BusinessUnitType, UnitsIndexResponseDto } from "@japra/api-contract";
import { Building2, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { createBusinessUnit } from "@/lib/workspace/workspaceClient";

const UNIT_TYPES: BusinessUnitType[] = ["RETAIL", "SERVICES", "MANUFACTURING", "AGENCY"];

interface CreateUnitFormProps {
  quotas?: UnitsIndexResponseDto["quotas"];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: () => Promise<void> | void;
}

export function CreateUnitForm({
  quotas,
  onBeforeSubmit,
  onError,
  onCreated,
}: CreateUnitFormProps) {
  const [isPending, startTransition] = useTransition();
  const [unitName, setUnitName] = useState("");
  const [unitType, setUnitType] = useState<BusinessUnitType>("RETAIL");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await createBusinessUnit({ name: unitName, unit_type: unitType });
      if (!res.ok) {
        onError(res.data, "Failed to add business unit.");
        return;
      }
      setUnitName("");
      await onCreated();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <Building2 className="size-4 text-accent" aria-hidden />
        <span>Add Business Unit</span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Business Unit Name</label>
          <input
            type="text"
            required
            value={unitName}
            onChange={(e) => setUnitName(e.target.value)}
            placeholder="e.g., Jakarta Retail"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Business Unit Type</label>
          <select
            value={unitType}
            onChange={(e) => setUnitType(e.target.value as BusinessUnitType)}
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
          >
            {UNIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
                {quotas && !quotas.allowed_unit_types.includes(type) ? " (Business+)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        <Plus className="size-3.5" aria-hidden />
        <span>Save Business Unit</span>
      </button>
    </form>
  );
}
