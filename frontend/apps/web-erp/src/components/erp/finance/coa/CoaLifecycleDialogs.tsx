"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { ErpConfirmModal } from "@/components/erp/shared/overlays/ErpConfirmModal";

interface CoaStatusConfirmModalProps {
  account: CoaAccountDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: (account: CoaAccountDto, nextActive: boolean) => void;
}

export function CoaStatusConfirmModal({
  account,
  submitting,
  errorMessage,
  onClose,
  onConfirm,
}: CoaStatusConfirmModalProps) {
  const isArchiving = Boolean(account?.is_active);
  const nextActive = !isArchiving;

  return (
    <ErpConfirmModal
      open={Boolean(account)}
      onClose={onClose}
      ariaLabel={isArchiving ? "Archive COA account" : "Reactivate COA account"}
      eyebrow={isArchiving ? "Archive Account" : "Reactivate Account"}
      eyebrowTone={isArchiving ? "danger" : "accent"}
      title={
        account
          ? `${isArchiving ? "Archive" : "Reactivate"} [${account.code}] ${account.name}?`
          : isArchiving
            ? "Archive COA Account"
            : "Reactivate COA Account"
      }
      errorMessage={errorMessage}
      submitting={submitting}
      confirmLabel={
        submitting
          ? isArchiving
            ? "Archiving..."
            : "Reactivating..."
          : isArchiving
            ? "Archive Account"
            : "Reactivate Account"
      }
      confirmTone={isArchiving ? "warning" : "positive"}
      onConfirm={() => {
        if (account) onConfirm(account, nextActive);
      }}
    >
      {isArchiving ? (
        <p className="leading-relaxed text-muted">
          Archived accounts cannot be selected for new manual journals, opening balances, or
          cash/bank mappings. Existing transactions and historical financial reports remain
          intact.
        </p>
      ) : (
        <p className="leading-relaxed text-muted">
          Reactivating this account makes it selectable again for new manual journals, opening
          balances, and cash/bank account mappings.
        </p>
      )}
    </ErpConfirmModal>
  );
}
