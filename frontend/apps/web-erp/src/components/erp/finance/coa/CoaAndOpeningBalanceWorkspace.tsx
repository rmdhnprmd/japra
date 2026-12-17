"use client";

import { Scale } from "lucide-react";
import { CoaDeleteModal } from "@/components/erp/finance/coa/CoaDeleteModal";
import { CoaEditModal } from "@/components/erp/finance/coa/CoaEditModal";
import { CoaStatusConfirmModal } from "@/components/erp/finance/coa/CoaLifecycleDialogs";
import { CoaOverviewSection } from "@/components/erp/finance/coa/CoaOverviewSection";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import { useCoaWorkspace } from "@/components/erp/finance/coa/useCoaWorkspace";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  ErpCtaPillLink,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

const LOADING_MESSAGE = "Loading Chart of Accounts...";

function CoaAndOpeningBalanceWorkspaceContent() {
  const {
    submissions,
    summary,
    groupedAccounts,
    filteredCount,
    totalAccountCount,
    canManageCoa,
    activeBranches,
    branchNameById,
    loading,
    reload,
    exportingCsv,
    handleExportCsv,
    feedback,
    redirectBanner,
    filter,
    actions,
  } = useCoaWorkspace();

  return (
    <ErpListWorkspaceShell
      title="Chart of Accounts"
      description="Structured ledger classifications and opening balances for this branch scope."
      headerActions={
        canManageCoa ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErpLinkButton
              href={COA_ROUTES.createOpeningBalance}
              variant="secondary"
              className="bg-surface"
            >
              <Scale className="size-3.5" aria-hidden />
              <span>Opening Balance</span>
            </ErpLinkButton>
            <ErpCtaPillLink href={COA_ROUTES.createAccount}>
              <span>New Account</span>
            </ErpCtaPillLink>
          </div>
        ) : undefined
      }
      subNav={<FinanceSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage={LOADING_MESSAGE}
      overlays={
        <>
          <CoaEditModal
            account={actions.editingAccount}
            open={actions.editModalOpen}
            activeBranches={activeBranches}
            submitting={actions.submitting}
            errorMessage={actions.errorMessage}
            onClose={actions.closeEdit}
            onExited={actions.clearEditAccount}
            onSave={actions.saveEdit}
          />

          <CoaStatusConfirmModal
            account={actions.statusTarget}
            submitting={actions.submitting}
            errorMessage={actions.errorMessage}
            onClose={actions.closeStatus}
            onConfirm={actions.confirmStatus}
          />

          <CoaDeleteModal
            open={actions.deleteModalOpen}
            account={actions.deletingAccount}
            activeBranches={activeBranches}
            submitting={actions.submitting}
            errorMessage={actions.errorMessage}
            onClose={actions.closeDelete}
            onExited={actions.clearDeleteAccount}
            onConfirm={actions.confirmDelete}
          />
        </>
      }
    >
      <CoaOverviewSection
        summary={summary}
        submissions={submissions}
        groupedAccounts={groupedAccounts}
        filteredCount={filteredCount}
        totalAccountCount={totalAccountCount}
        canManage={canManageCoa}
        branchNameById={branchNameById}
        refreshing={loading}
        onRefresh={() => void reload()}
        exportingCsv={exportingCsv}
        onExportCsv={() => void handleExportCsv()}
        filter={filter}
        onEdit={actions.openEdit}
        onToggleStatus={actions.openStatus}
        onDelete={actions.openDelete}
      />
    </ErpListWorkspaceShell>
  );
}

export function CoaAndOpeningBalanceWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <CoaAndOpeningBalanceWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
