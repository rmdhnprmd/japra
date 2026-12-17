"use client";

import type { PurchaseRequisitionDetailDto, SupplierDto } from "@japra/api-contract";
import { useEffect, useState, type FormEvent } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import type { ConvertRequisitionToPoPayload } from "@/lib/workspace/client/purchasing/requisitions";
import { formatIdr } from "@/lib/workspace/formatters";

interface ConvertLineDraft {
  pr_line_id: string;
  product_id: string;
  label: string;
  ordered_qty: number;
  unit_price: string;
  tax_rate: string;
}

interface ConvertRequisitionToPoModalProps {
  open: boolean;
  requisition: PurchaseRequisitionDetailDto | null;
  suppliers: SupplierDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSubmit: (prId: string, payload: ConvertRequisitionToPoPayload) => Promise<void>;
}

export function ConvertRequisitionToPoModal({
  open,
  requisition,
  suppliers,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSubmit,
}: ConvertRequisitionToPoModalProps) {
  const [supplierId, setSupplierId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lineDrafts, setLineDrafts] = useState<ConvertLineDraft[]>([]);

  useEffect(() => {
    if (!open || !requisition) return;
    let active = true;
    async function syncDefaults() {
      if (!active || !requisition) return;
      const pref = requisition.lines.find((l) => l.preferred_supplier_id)?.preferred_supplier_id;
      setSupplierId(pref ?? suppliers[0]?.id ?? "");
      setDeliveryDate(requisition.needed_by_date ?? "");
      setNotes(`Converted from PR ${requisition.pr_number}`);
      setLineDrafts(
        requisition.lines.map((l) => ({
          pr_line_id: l.id,
          product_id: l.product_id,
          label: `${l.sku ?? ""} ${l.product_name ?? ""}`.trim(),
          ordered_qty: l.qty_requested,
          unit_price: String(l.estimated_unit_price > 0 ? l.estimated_unit_price : 0),
          tax_rate: "0",
        })),
      );
    }
    void syncDefaults();
    return () => {
      active = false;
    };
  }, [open, requisition, suppliers]);

  const patchLine = (id: string, patch: Partial<ConvertLineDraft>) =>
    setLineDrafts((prev) => prev.map((d) => (d.pr_line_id === id ? { ...d, ...patch } : d)));

  const previewTotal = lineDrafts.reduce((sum, l) => {
    const price = Math.max(0, Number(l.unit_price) || 0);
    const tax = Math.max(0, Math.min(1, Number(l.tax_rate) || 0));
    return sum + l.ordered_qty * price * (1 + tax);
  }, 0);

  async function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!requisition || !supplierId) return;
    await onSubmit(requisition.id, {
      supplier_id: supplierId,
      expected_delivery_date: deliveryDate || undefined,
      notes: notes.trim() || undefined,
      lines: lineDrafts.map((l) => ({
        pr_line_id: l.pr_line_id,
        product_id: l.product_id,
        ordered_qty: l.ordered_qty,
        unit_price: Number(l.unit_price) || 0,
        tax_rate: Number(l.tax_rate) || 0,
      })),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      titleId="convert-pr-to-po-modal-title"
      title="Convert Requisition to Draft PO"
      titleBadge={requisition ? <ErpCodeBadge code={requisition.pr_number} /> : undefined}
      subtitle="Creates a linked Purchase Order in DRAFT status for supplier confirmation."
      closeDisabled={submitting}
      panelClassName="w-full max-w-2xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={(e) => void handleFormSubmit(e)}
      footerLeading={
        <span className="font-mono text-xs text-muted">
          PO Est. Total: <strong className="text-ink">{formatIdr(previewTotal)}</strong>
        </span>
      }
      submitting={submitting}
      submitDisabled={!supplierId || lineDrafts.some((l) => (Number(l.unit_price) || 0) <= 0)}
      submitLabel="Convert & Open Draft PO"
    >
      <div className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField htmlFor="conv-po-supplier" label="Supplier *">
            <ErpSelect
              id="conv-po-supplier"
              value={supplierId}
              disabled={submitting}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 h-9 text-xs"
            >
              <option value="">Select supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField htmlFor="conv-po-delivery" label="Expected Delivery Date">
            <ErpInput
              id="conv-po-delivery"
              type="date"
              value={deliveryDate}
              disabled={submitting}
              onChange={(e) => setDeliveryDate(e.target.value)}
              className="mt-1 h-9 text-xs"
            />
          </ErpFormField>
        </div>
        <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-line bg-bg/40 p-3">
          {lineDrafts.map((line, i) => (
            <div
              key={line.pr_line_id}
              className="grid items-center gap-2 border-b border-line/60 pb-2 last:border-b-0 last:pb-0 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                <p className="truncate font-medium text-ink">{line.label}</p>
                <p className="font-mono text-[11px] text-muted">Qty: {line.ordered_qty}</p>
              </div>
              <div className="sm:col-span-4">
                <ErpInput
                  type="number"
                  step="any"
                  min="0.01"
                  aria-label={`Unit price ${i + 1}`}
                  disabled={submitting}
                  value={line.unit_price}
                  onChange={(e) => patchLine(line.pr_line_id, { unit_price: e.target.value })}
                  className="h-8 bg-surface text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <ErpSelect
                  aria-label={`Tax rate ${i + 1}`}
                  disabled={submitting}
                  value={line.tax_rate}
                  onChange={(e) => patchLine(line.pr_line_id, { tax_rate: e.target.value })}
                  className="h-8 bg-surface text-xs"
                >
                  <option value="0">Non-PPN (0%)</option>
                  <option value="0.11">PPN 11%</option>
                </ErpSelect>
              </div>
            </div>
          ))}
        </div>
        <ErpFormField htmlFor="conv-po-notes" label="PO Notes">
          <ErpTextarea
            id="conv-po-notes"
            rows={2}
            maxLength={500}
            disabled={submitting}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 text-xs"
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
