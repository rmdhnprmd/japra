"use client";

import { ApBillsList } from "@/components/erp/finance/ap/ApBillsList";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { type ApStatusFilter, useApWorkspace } from "@/components/erp/finance/ap/useApWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";

export function ApWorkspace() {
  const {
    currentUserId,
    feedback,
    loading,
    submitting,
    canVerify,
    canEscalateVerify,
    canRequestSettlement,
    filter,
    handleVerify,
    handleEscalateVerify,
    handleRequestEmergencySettlement,
  } = useApWorkspace();

  return (
    <ErpListWorkspaceShell<ApStatusFilter>
      title="AP Verification & 4-Path SoD Disbursement"
      description="Verify PO vs GRN vs Supplier Bill (2105 -> 2101), settle AP across 4 SoD paths, or route to TA Executive Emergency Settlement."
      search={{
        id: "ap-bill-search",
        name: "ap_bill_search",
        ariaLabel: "Filter AP bills by bill number, supplier, PO, or invoice",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter Bill / Supplier / PO / Inv...",
      }}
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Filter AP bills by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading Supplier Bills..."
    >
      <ApBillsList
        bills={filter.filteredItems}
        isFiltered={filter.isFiltered}
        currentUserId={currentUserId}
        canVerify={canVerify}
        canEscalateVerify={canEscalateVerify}
        canRequestSettlement={canRequestSettlement}
        submitting={submitting}
        onVerify={handleVerify}
        onEscalateVerify={handleEscalateVerify}
        onRequestEmergencySettlement={handleRequestEmergencySettlement}
      />
    </ErpListWorkspaceShell>
  );
}
