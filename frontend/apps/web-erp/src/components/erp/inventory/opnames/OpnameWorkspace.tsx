"use client";

import type { ProductDto, StockOpnameDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import { OpnameSessionCard } from "@/components/erp/inventory/opnames/OpnameSessionCard";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface OpnameWorkspaceProps {
  opnames: StockOpnameDto[];
  products: ProductDto[];
  canMutate: boolean;
  submitting: boolean;
  onStart: (notes: string) => Promise<boolean>;
  onRecordLine: (opnameId: string, productId: string, countedQty: number) => Promise<boolean>;
  onSubmit: (opnameId: string) => Promise<void>;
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
    const ok = await onStart(notes.trim());
    if (ok) {
      setNotes("");
    }
  }

  return (
    <div className="space-y-4">
      {canMutate ? (
        <form onSubmit={handleStart}>
          <ErpFormSectionCard title="Start Stock Opname" headerBorder={false}>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <ErpInput
                id="opname-session-notes"
                name="opname_notes"
                aria-label="Opname session notes"
                autoComplete="off"
                noMargin
                placeholder="Opname session notes (e.g. Monthly cycle count)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-w-64 flex-1"
              />
              <ErpButton type="submit" disabled={submitting}>
                Start Stock Opname
              </ErpButton>
            </div>
          </ErpFormSectionCard>
        </form>
      ) : null}

      {opnames.length === 0 ? (
        <ErpStatusBox message="No stock opname sessions found." />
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
