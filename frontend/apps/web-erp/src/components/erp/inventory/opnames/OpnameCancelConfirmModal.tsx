"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import { Ban, ShieldAlert } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import { summarizeOpname } from "./opnameUtils";

interface OpnameCancelConfirmModalProps {
  open: boolean;
  opname: StockOpnameDto | null;
  submitting: boolean;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (opnameId: string) => Promise<boolean>;
}

export function OpnameCancelConfirmModal({
  open,
  opname,
  submitting,
  onClose,
  onExited,
  onConfirm,
}: OpnameCancelConfirmModalProps) {
  const metrics = opname ? summarizeOpname(opname) : null;
  const subtitle = opname
    ? [
        opname.branch_name ?? "Active Branch",
        opname.created_by_name ? `By ${opname.created_by_name}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(opname)}
      onClose={onClose}
      onExited={onExited}
      title="Cancel Stock Opname"
      titleId="opname-cancel-confirm-title"
      code={opname?.opname_number}
      codeTitle="Stock Opname document number"
      subtitle={subtitle}
      panelClassName="w-full max-w-lg"
      submitting={submitting}
      confirmDisabled={!opname || opname.status !== "IN_PROGRESS"}
      cancelLabel="Keep Session"
      confirmVariant="danger"
      confirmIcon={<Ban className="size-3.5" aria-hidden />}
      confirmLabel={submitting ? "Cancelling..." : "Cancel Opname"}
      footerNote={<span>Irreversible · Status CANCELLED</span>}
      onConfirm={() => {
        if (!opname) return;
        return onConfirm(opname.id);
      }}
    >
      {metrics ? (
        <>
          <section className="pb-5">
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
          </section>

          <section className="py-5">
            <p className="text-[13px] leading-relaxed text-muted">
              This session will be marked{" "}
              <span className="font-mono text-[12px] font-semibold text-danger-ink">
                CANCELLED
              </span>{" "}
              and locked from further SKU counts or approval submission, with zero
              stock or General Ledger impact.
            </p>
          </section>

          <section className="pt-5">
            <ErpGovernanceNote
              icon={ShieldAlert}
              tone="warning"
              title="Audit Trail Preserved"
            >
              Cancellation cannot be undone. The document number remains archived in
              the audit trail and will not be reused.
            </ErpGovernanceNote>
          </section>
        </>
      ) : null}
    </ErpSheetConfirmModal>
  );
}
