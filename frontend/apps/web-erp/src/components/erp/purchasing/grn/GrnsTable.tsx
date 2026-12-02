"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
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
        const totalReceived = grn.lines.reduce((sum, l) => sum + l.received_qty, 0);
        const totalDamaged = grn.lines.reduce((sum, l) => sum + l.damaged_qty, 0);
        const totalValue = grn.lines.reduce((sum, l) => sum + l.line_total, 0);
        const itemLabel = grn.lines.length === 1 ? "1 item" : `${grn.lines.length} items`;

        const quickActions: ErpRowActionItem[] =
          canMutate && grn.status === "POSTED" && onReverseGrn
            ? [
                {
                  id: "reverse",
                  label: "Reverse GRN",
                  icon: RotateCcw,
                  tone: "danger",
                  disabled: submitting,
                  onSelect: () => onReverseGrn(grn),
                },
              ]
            : [];

        const detailHref = `/purchasing/grn/${grn.id}`;

        return (
          <ErpDocumentCard
            key={grn.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {grn.grn_number}
              </Link>
            }
            badges={
              <>
                <ErpStatusBadge tone={isReversed ? "danger" : "mint"}>
                  {formatEnumLabel(grn.status)}
                </ErpStatusBadge>
                {grn.po_number ? (
                  <span className="rounded-md border border-line bg-bg/80 px-2 py-0.5 font-mono text-[10px] text-muted">
                    PO {grn.po_number}
                  </span>
                ) : null}
              </>
            }
            subtitle={`${grn.supplier_name ?? "Supplier"}${grn.branch_name ? ` · ${grn.branch_name}` : ""}`}
            meta={
              <>
                Received by {grn.received_by_name ?? "Warehouse"} on{" "}
                {formatDateTimeId(grn.received_at)}
                {grn.vendor_delivery_no ? ` · Surat Jalan: ${grn.vendor_delivery_no}` : ""}
                {isReversed ? (
                  <span className="mt-1 block text-danger-ink">
                    Reversed by {grn.reversed_by_name ?? "Staff"} on{" "}
                    {formatDateTimeId(grn.reversed_at ?? null)}
                    {grn.reversal_reason ? ` — ${grn.reversal_reason}` : ""}
                  </span>
                ) : null}
              </>
            }
            totalAmount={formatIdr(totalValue)}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · {totalReceived} received
                {totalDamaged > 0 ? ` · ${totalDamaged} damaged` : ""}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for GRN ${grn.grn_number}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
    </div>
  );
}
