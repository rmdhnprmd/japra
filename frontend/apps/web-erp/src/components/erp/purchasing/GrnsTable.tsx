"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/ErpDocumentCard";
import { ErpRowActionMenu } from "@/components/erp/shared/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface GrnsTableProps {
  grns: GoodsReceivedNoteDto[];
  isFiltered?: boolean;
  canMutate?: boolean;
  submitting?: boolean;
  onReverseGrn?: (grn: GoodsReceivedNoteDto) => void;
}

export function GrnsTable({
  grns,
  isFiltered = false,
  canMutate = false,
  submitting = false,
  onReverseGrn,
}: GrnsTableProps) {
  if (grns.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Goods Received Notes match the current filter."
            : "No Goods Received Notes recorded yet."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {grns.map((grn) => {
        const isReversed = grn.status === "REVERSED";

        return (
          <ErpDocumentCard
            key={grn.id}
            documentNumber={`${grn.grn_number} · PO ${grn.po_number ?? "—"}`}
            subtitle={`${grn.supplier_name ?? "Supplier"} · Received by ${grn.received_by_name ?? "Warehouse"} on ${formatDateTimeId(grn.received_at)}`}
            meta={
              grn.vendor_delivery_no || isReversed ? (
                <>
                  {grn.vendor_delivery_no ? (
                    <span className="block font-mono text-[10.5px]">
                      Surat Jalan: {grn.vendor_delivery_no}
                    </span>
                  ) : null}
                  {isReversed ? (
                    <span className="mt-1 block text-danger-ink">
                      Reversed by {grn.reversed_by_name ?? "Staff"} on{" "}
                      {formatDateTimeId(grn.reversed_at ?? null)}
                      {grn.reversal_reason ? ` — Reason: ${grn.reversal_reason}` : ""}
                    </span>
                  ) : null}
                </>
              ) : undefined
            }
            headerRight={
              <div className="flex items-center gap-2">
                <ErpStatusBadge tone={isReversed ? "danger" : "mint"}>
                  {formatEnumLabel(grn.status)}
                </ErpStatusBadge>
                {canMutate && grn.status === "POSTED" && onReverseGrn ? (
                  <ErpRowActionMenu
                    ariaLabel={`Actions for GRN ${grn.grn_number}`}
                    title="GRN actions"
                    disabled={submitting}
                    items={[
                      {
                        id: "reverse",
                        label: "Reverse GRN",
                        icon: RotateCcw,
                        tone: "danger",
                        onSelect: () => onReverseGrn(grn),
                      },
                    ]}
                  />
                ) : null}
              </div>
            }
          >
            {grn.lines.map((line) => (
              <ErpDocumentCardLineRow
                key={line.id}
                sku={line.sku}
                name={line.product_name}
                metrics={
                  <>
                    Good: {line.received_qty} · Damaged/RTV: {line.damaged_qty} · Cost:{" "}
                    {formatIdr(line.unit_cost)}
                  </>
                }
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
