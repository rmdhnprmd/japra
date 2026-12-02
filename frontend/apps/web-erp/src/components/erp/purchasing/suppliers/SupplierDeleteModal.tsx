"use client";

import type { SupplierDto } from "@japra/api-contract";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpModalFrame";

interface SupplierDeleteModalProps {
  open: boolean;
  supplier: SupplierDto | null;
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
  return (
    <ErpConfirmModal
      open={open && Boolean(supplier)}
      onClose={onClose}
      onExited={onExited}
      ariaLabel={supplier ? `Delete Supplier · ${supplier.code}` : "Delete Supplier"}
      eyebrow={supplier?.code}
      title={supplier ? `Delete Supplier · ${supplier.name}` : "Delete Supplier"}
      errorMessage={errorMessage}
      submitting={submitting}
      cancelLabel="Cancel"
      confirmLabel={submitting ? "Deleting..." : "Delete Supplier"}
      onConfirm={() => {
        if (supplier) void onConfirm(supplier.id);
      }}
    >
      <p className="leading-relaxed text-muted">
        This supplier will be soft-deleted and hidden from the active directory. Existing Purchase
        Orders, GRNs, and Supplier Bills remain intact for audit and financial records.
      </p>
    </ErpConfirmModal>
  );
}
