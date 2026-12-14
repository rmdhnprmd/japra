"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { useState } from "react";
import {
  ErpSheetConfirmModal,
  ErpSheetReasonField,
  ErpSheetSummaryStrip,
  type ErpSheetSummaryItem,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

const MIN_REASON_LENGTH = 3;
const MAX_REASON_LENGTH = 500;

interface GrnReverseModalProps {
  open: boolean;
  grn: GoodsReceivedNoteDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (grnId: string, reason: string) => Promise<boolean>;
}

/**
 * Builds the hairline-divided summary KPI strip for the GRN reversal sheet.
 */
function buildGrnReverseSummaryItems(
  grn: GoodsReceivedNoteDto,
): ErpSheetSummaryItem[] {
  const totalGoodQty = grn.lines.reduce((sum, line) => sum + line.received_qty, 0);
  const totalDamagedQty = grn.lines.reduce((sum, line) => sum + line.damaged_qty, 0);
  const totalValue = grn.lines.reduce((sum, line) => sum + line.line_total, 0);

  return [
    {
      label: "Intake Value",
      value: formatIdr(totalValue),
      mono: true,
    },
    {
      label: "Good Qty",
      value:
        totalDamagedQty > 0
          ? `${totalGoodQty} (${totalDamagedQty} dmg)`
          : `${totalGoodQty}`,
      mono: true,
    },
    {
      label: "Source PO",
      value: grn.po_number ?? "—",
      mono: true,
      tone: "muted",
    },
  ];
}

/**
 * Quiet-luxury confirmation sheet for reversing a posted Goods Received Note.
 */
export function GrnReverseModal({
  open,
  grn,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: GrnReverseModalProps) {
  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleClose() {
    setValidationError(null);
    onClose();
  }

  function handleExited() {
    setReason("");
    setValidationError(null);
    onExited?.();
  }

  async function handleConfirm() {
    if (!grn) return;
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON_LENGTH) {
      setValidationError("Enter a reversal reason of at least 3 characters.");
      return;
    }
    setValidationError(null);
    await onConfirm(grn.id, trimmed);
  }

  const supplierName = grn?.supplier_name?.trim() || "Supplier";
  const branchName = grn?.branch_name?.trim() || "Branch";
  const deliveryRef = grn?.vendor_delivery_no?.trim() || null;
  const lineCountLabel = grn
    ? `${grn.lines.length} ${grn.lines.length === 1 ? "line item" : "line items"}`
    : null;

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(grn)}
      onClose={handleClose}
      onExited={handleExited}
      title="Reverse Goods Received Note"
      titleId="grn-reverse-modal-title"
      code={grn?.grn_number}
      codeTitle="GRN number"
      subtitle={
        lineCountLabel ? `${lineCountLabel} · Physical intake reversal` : undefined
      }
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      confirmDisabled={reason.trim().length < MIN_REASON_LENGTH}
      cancelLabel="Keep GRN"
      confirmLabel={submitting ? "Reversing..." : "Reverse GRN"}
      confirmIcon={<RotateCcw className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Irreversible · Status REVERSED"
      errorTitle="Unable to Reverse GRN"
      errorMessage={validationError ?? errorMessage}
      onConfirm={handleConfirm}
    >
      {grn ? (
        <>
          <section className="pb-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <ErpUserAvatar
                  name={supplierName}
                  src={grn.supplier_avatar_data_url ?? null}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-ink">
                    {supplierName}
                  </p>
                  <p className="truncate text-[11.5px] text-muted">
                    {branchName} · Received {formatDateTimeId(grn.received_at)}
                  </p>
                </div>
              </div>
              {deliveryRef ? (
                <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                  SJ {deliveryRef}
                </span>
              ) : null}
            </div>

            <ErpSheetSummaryStrip
              items={buildGrnReverseSummaryItems(grn)}
              className="mt-4"
            />
          </section>

          <section className="py-5">
            <ErpSheetReasonField
              id="grn-reverse-reason"
              label="Reversal Reason"
              value={reason}
              onChange={(next) => {
                setReason(next);
                if (validationError) setValidationError(null);
              }}
              minLength={MIN_REASON_LENGTH}
              maxLength={MAX_REASON_LENGTH}
              disabled={submitting}
              placeholder="e.g., Wrong quantity entered from Delivery Note DN-001"
            />
          </section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={ShieldAlert}
              tone="warning"
              title="Stock, PO & Ledger Impact"
            >
              Reversal deducts received stock via a{" "}
              <span className="font-mono text-[11px] font-semibold text-ink">
                GRN_REVERSAL
              </span>{" "}
              movement, posts a reversing GL journal, and restores remaining PO
              quantities. Blocked if stock has been consumed or a linked Supplier
              Bill is submitted or verified.
            </ErpGovernanceNote>
          </section>
        </>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
