"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState } from "react";
import { CashBankAccountEditModal } from "@/components/erp/finance/cash-bank/CashBankAccountEditModal";
import {
  CASH_BANK_ROUTES,
  CashBankOverviewSection,
} from "@/components/erp/finance/cash-bank/CashBankOverviewSection";
import { CashBankTransferModal } from "@/components/erp/finance/cash-bank/CashBankTransferModal";
import { useCashBankWorkspace } from "@/components/erp/finance/cash-bank/useCashBankWorkspace";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  ErpCtaPillLink,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetConfirmModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { formatIdr } from "@/lib/workspace/formatters";

const LOADING_MESSAGE = "Loading Cash & Bank...";

function CashBankWorkspaceContent() {
  const {
    accounts,
    reconciliations,
    canMutate,
    loading,
    submitting,
    modalError,
    setModalError,
    reload,
    feedback,
    redirectBanner,
    handleSaveAccount,
    handleToggleAccountStatus,
    handleTransferFunds,
  } = useCashBankWorkspace();

  const [editingAccount, setEditingAccount] = useState<CashBankAccountDto | null>(null);
  const [archivingAccount, setArchivingAccount] = useState<CashBankAccountDto | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const handleRequestToggleStatus = (account: CashBankAccountDto) => {
    setModalError(null);
    if (account.is_active === false) {
      void handleToggleAccountStatus(account, true);
    } else {
      setArchivingAccount(account);
    }
  };

  const overlays = canMutate ? (
    <>
      <CashBankAccountEditModal
        account={editingAccount}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
      />
      <CashBankTransferModal
        open={transferOpen}
        accounts={accounts}
        submitting={submitting}
        errorMessage={modalError}
        onClose={() => {
          setModalError(null);
          setTransferOpen(false);
        }}
        onTransfer={handleTransferFunds}
      />
      <ErpSheetConfirmModal
        open={Boolean(archivingAccount)}
        onClose={() => {
          setModalError(null);
          setArchivingAccount(null);
        }}
        titleId="cash-bank-archive-modal-title"
        subtitle="Archive Cash or Bank Account"
        title={archivingAccount ? `Archive ${archivingAccount.name}?` : "Archive Account"}
        errorMessage={modalError}
        submitting={submitting}
        confirmLabel={submitting ? "Archiving..." : "Archive Account"}
        confirmVariant="danger"
        onConfirm={() => {
          if (!archivingAccount) return;
          void handleToggleAccountStatus(archivingAccount, false).then((ok) => {
            if (ok) {
              setArchivingAccount(null);
            }
          });
        }}
      >
        <p className="text-xs leading-relaxed text-muted">
          Archived Cash/Bank accounts cannot be used for new AP payments, AR receipts, or bank
          reconciliations. Accounts must have zero balance (current:{" "}
          <span className="font-mono font-semibold text-ink">
            {archivingAccount ? formatIdr(archivingAccount.balance) : "Rp 0"}
          </span>
          ) and no active reconciliations.
        </p>
      </ErpSheetConfirmModal>
    </>
  ) : undefined;

  return (
    <ErpListWorkspaceShell
      title="Cash & Bank"
      description="Balances held across branch Cash registers and Bank accounts, and the statements reconciling them."
      headerActions={
        canMutate ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpLinkButton
              href={CASH_BANK_ROUTES.createAccount}
              variant="secondary"
              className="whitespace-nowrap bg-surface"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>New Account</span>
            </ErpLinkButton>
            <ErpCtaPillLink href={CASH_BANK_ROUTES.createReconciliation}>
              <span>Start Reconciliation</span>
            </ErpCtaPillLink>
          </div>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage={LOADING_MESSAGE}
      overlays={overlays}
    >
      <CashBankOverviewSection
        accounts={accounts}
        reconciliations={reconciliations}
        canMutate={canMutate}
        refreshing={loading}
        onRefresh={() => void reload()}
        onOpenTransferModal={() => {
          setModalError(null);
          setTransferOpen(true);
        }}
        onEditAccount={(account) => {
          setModalError(null);
          setEditingAccount(account);
        }}
        onToggleAccountStatus={handleRequestToggleStatus}
      />
    </ErpListWorkspaceShell>
  );
}

export function CashBankWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <CashBankWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
