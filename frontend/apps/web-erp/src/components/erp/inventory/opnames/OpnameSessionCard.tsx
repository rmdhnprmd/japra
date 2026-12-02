"use client";

import type { ProductDto, StockOpnameDto } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/documents/ErpDocumentCard";
import {
  ErpButton,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface OpnameSessionCardProps {
  opname: StockOpnameDto;
  products: ProductDto[];
  canMutate: boolean;
  submitting: boolean;
  onRecordLine: (opnameId: string, productId: string, countedQty: number) => Promise<boolean>;
  onSubmit: (opnameId: string) => Promise<void>;
}

const OPNAME_STATUS_TONE: Record<string, ErpStatusBadgeTone> = {
  IN_PROGRESS: "sky",
  PENDING_APPROVAL: "peach",
  SUBMITTED: "peach",
  APPROVED: "mint",
  REJECTED: "danger",
};

export function OpnameSessionCard({
  opname,
  products,
  canMutate,
  submitting,
  onRecordLine,
  onSubmit,
}: OpnameSessionCardProps) {
  const [selectedProductId, setSelectedProductId] = useState("");
  const [countedQty, setCountedQty] = useState("0");

  async function handleRecordCount(e: FormEvent) {
    e.preventDefault();
    if (!selectedProductId) return;
    const ok = await onRecordLine(opname.id, selectedProductId, Number(countedQty) || 0);
    if (ok) {
      setSelectedProductId("");
      setCountedQty("0");
    }
  }

  const canRecord = canMutate && opname.status === "IN_PROGRESS";

  return (
    <ErpDocumentCard
      documentNumber={opname.opname_number}
      subtitle={opname.branch_name ?? "Branch"}
      meta={`Started ${formatDateTimeId(opname.started_at)} · By ${opname.created_by_name ?? "Staff"}${
        opname.approved_by_name ? ` · Approved by ${opname.approved_by_name}` : ""
      }`}
      headerRight={
        <div className="flex items-center gap-2">
          <ErpStatusBadge
            tone={OPNAME_STATUS_TONE[opname.status] ?? "neutral"}
            mono={false}
            className="text-[10.5px]"
          >
            {formatEnumLabel(opname.status)}
          </ErpStatusBadge>
          {canRecord ? (
            <ErpButton
              size="sm"
              disabled={submitting || opname.lines.length === 0}
              onClick={() => onSubmit(opname.id)}
            >
              Submit for Approval
            </ErpButton>
          ) : null}
        </div>
      }
    >
      {canRecord ? (
        <form
          onSubmit={handleRecordCount}
          className="flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5"
        >
          <ErpSelect
            id={`opname-sku-${opname.id}`}
            name={`opname_sku_${opname.id}`}
            noMargin
            sizeVariant="compact"
            aria-label={`Select SKU to count for ${opname.opname_number}`}
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="min-w-52 flex-1 text-xs"
          >
            <option value="">Select SKU to count...</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name}
              </option>
            ))}
          </ErpSelect>
          <ErpInput
            id={`opname-qty-${opname.id}`}
            name={`opname_qty_${opname.id}`}
            noMargin
            sizeVariant="compact"
            aria-label={`Counted quantity for ${opname.opname_number}`}
            type="number"
            min="0"
            step="0.01"
            autoComplete="off"
            value={countedQty}
            onChange={(e) => setCountedQty(e.target.value)}
            className="w-28 text-xs"
            placeholder="Counted"
          />
          <ErpButton
            type="submit"
            variant="secondary"
            size="sm"
            disabled={submitting || !selectedProductId}
            className="bg-surface font-semibold"
          >
            Record Count
          </ErpButton>
        </form>
      ) : null}

      {opname.lines.map((line) => (
        <ErpDocumentCardLineRow
          key={line.id}
          sku={line.sku}
          name={line.product_name}
          metrics={
            <>
              Snapshot: {line.counted_at_snapshot_qty} · Counted:{" "}
              <span className="font-semibold text-ink">{line.counted_qty}</span> · Variance:{" "}
              <span
                className={`font-semibold ${
                  line.adjustment_variance < 0
                    ? "text-danger-ink"
                    : line.adjustment_variance > 0
                      ? "text-[var(--tint-ink-mint)]"
                      : "text-ink"
                }`}
              >
                {line.adjustment_variance > 0
                  ? `+${line.adjustment_variance}`
                  : line.adjustment_variance}
              </span>{" "}
              · Impact: {formatIdr(line.variance_value)}
            </>
          }
        />
      ))}
    </ErpDocumentCard>
  );
}