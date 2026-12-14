"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import { Send } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import { summarizeOpname } from "./opnameUtils";

interface OpnameSubmitConfirmModalProps {
  open: boolean;
  opname: StockOpnameDto | null;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (opnameId: string) => Promise<boolean>;
}

export function OpnameSubmitConfirmModal({
  open,
  opname,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: OpnameSubmitConfirmModalProps) {
  const metrics = opname ? summarizeOpname(opname) : null;

  return (
    <ErpSheetConfirmModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title="Submit Stock Opname"
      titleId="opname-submit-confirm-title"
      code={opname?.opname_number}
      codeTitle="Stock Opname document number"
      subtitle={opname?.branch_name ?? "Active Branch"}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      confirmDisabled={!opname || opname.lines.length === 0}
      confirmVariant="primary"
      confirmIcon={<Send className="size-3.5" aria-hidden />}
      confirmLabel={submitting ? "Submitting..." : "Submit to Approval Inbox"}
      footerNote={<span>Locks further count edits</span>}
      onConfirm={() => {
        if (!opname) return;
        return onConfirm(opname.id);
      }}
    >
      {metrics ? (
        <div className="space-y-5">
          <ErpSheetSummaryStrip
            items={[
              {
                label: "SKUs Counted",
                value: formatGroupedNumber(metrics.lineCount),
                mono: true,
              },
              {
                label: "Discrepancies",
                value: formatGroupedNumber(metrics.discrepancyCount),
                mono: true,
                tone: metrics.discrepancyCount > 0 ? "danger" : "muted",
              },
              {
                label: "Abs. Variance",
                value: formatIdr(metrics.absVarianceValue),
                mono: true,
                tone: metrics.absVarianceValue > 0 ? "default" : "muted",
              },
            ]}
          />
          <p className="text-xs leading-relaxed text-muted">
            Once submitted, line quantities are locked and routed to Approval Inbox.
            Inventory valuation and General Ledger adjustments post only after approval.
          </p>
        </div>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
