"use client";

import type { SupplierDetailSummaryDto, SupplierDto } from "@japra/api-contract";
import { ShieldAlert, Trash2 } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";

type DeletableSupplier = Pick<SupplierDto, "id" | "code" | "name"> &
  Partial<Pick<SupplierDto, "bank_change_status">> & {
    summary?: Partial<
      Pick<SupplierDetailSummaryDto, "open_ap_balance" | "open_bills_count">
    > | null;
  };

interface SupplierDeleteModalProps {
  open: boolean;
  supplier: DeletableSupplier | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (supplierId: string) => Promise<boolean>;
}

export function SupplierDeleteModal({
  open,
  supplier,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: SupplierDeleteModalProps) {
  const openApBalance = supplier?.summary?.open_ap_balance ?? 0;
  const openBillsCount = supplier?.summary?.open_bills_count ?? 0;
  const hasOpenAp = openApBalance > 0;
  const hasPendingBankApproval =
    supplier?.bank_change_status === "PENDING_APPROVAL";

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(supplier)}
      onClose={onClose}
      onExited={onExited}
      title="Delete Supplier"
      titleId="delete-supplier-modal-title"
      code={supplier?.code}
      codeTitle="Supplier code"
      subtitle={supplier?.name}
      panelClassName="w-full max-w-md"
      submitting={submitting}
      cancelLabel="Cancel"
      confirmLabel={submitting ? "Deleting..." : "Delete Supplier"}
      confirmIcon={<Trash2 className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Soft delete · Audit records preserved"
      errorTitle="Unable to Delete"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (supplier) return onConfirm(supplier.id);
      }}
    >
      {hasOpenAp ? (
        <section className="pb-5">
          <ErpSheetSummaryStrip
            items={[
              {
                label: "Open AP Balance",
                value: formatIdr(openApBalance),
                mono: true,
                tone: "danger",
              },
              {
                label: "Open Bills",
                value: String(openBillsCount),
                mono: true,
                tone: "muted",
              },
            ]}
          />
        </section>
      ) : null}

      <section className="py-5 first:pt-0">
        <p className="text-[13px] leading-relaxed text-muted">
          This supplier will be soft-deleted and hidden from the active
          directory. Existing purchase orders, goods receipt notes, and supplier
          bills remain intact for audit and financial records.
        </p>
      </section>

      <section className="pt-5">
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="warning"
          title={
            hasPendingBankApproval
              ? "Pending Bank Change"
              : "Soft Delete & Audit Trail"
          }
        >
          {hasPendingBankApproval
            ? "This vendor has a pending bank detail change in the Approval Inbox. Soft-deleting removes them from active procurement while preserving audit history."
            : "This action is recorded in the audit trail. Once removed, this vendor can no longer be selected for new purchase orders or supplier bills."}
        </ErpGovernanceNote>
      </section>
    </ErpSheetConfirmModal>
  );
}
