"use client";

import { Download } from "lucide-react";
import { ApBillsList } from "@/components/erp/finance/ap/ApBillsList";
import { ApSummaryStrip } from "@/components/erp/finance/ap/ApSummaryStrip";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { type ApStatusFilter, useApWorkspace } from "@/components/erp/finance/ap/useApWorkspace";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";

export function ApWorkspace() {
  const {
    currentUserId,
    feedback,
    loading,
    reload,
    exportingCsv,
    submitting,
    canVerify,
    canEscalateVerify,
    canRequestSettlement,
    summary,
    pagedBills,
    paginationProps,
    filter,
    sort,
    handleVerify,
    handleEscalateVerify,
    handleRequestEmergencySettlement,
    handleExportCsv,
  } = useApWorkspace();

  return (
    <ErpListWorkspaceShell<ApStatusFilter>
      title="AP Verification & 4-Path SoD Disbursement"
      description="Verify PO vs GRN vs Supplier Bill (2105 -> 2101), settle AP across 4 SoD paths, or route to TA Executive Emergency Settlement."
      sheetActions={
        <div className="flex w-full min-w-0 flex-nowrap items-center justify-end gap-2 sm:w-auto">
          <ErpSearchInput
            id="ap-bill-search"
            name="ap_bill_search"
            aria-label="Filter AP bills by bill number, supplier, PO, or invoice"
            value={filter.search}
            onChange={(e) => filter.setSearch(e.target.value)}
            placeholder="Filter Bill / Supplier / PO / Inv..."
            containerClassName="min-w-0 flex-1 sm:w-48 sm:flex-none xl:w-56"
          />
          <ErpRefreshButton
            refreshing={loading}
            onClick={() => void reload()}
            ariaLabel="Refresh AP bills"
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
            disabled={loading || exportingCsv}
            onClick={() => void handleExportCsv()}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
          </ErpButton>
        </div>
      }
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Filter AP bills by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      beforeContent={
        !loading && summary.totalCount > 0 ? (
          <ApSummaryStrip summary={summary} />
        ) : undefined
      }
      loading={loading}
      loadingMessage="Loading Supplier Bills..."
      pagination={paginationProps}
    >
      <ApBillsList
        bills={pagedBills}
        isFiltered={filter.isFiltered}
        currentUserId={currentUserId}
        canVerify={canVerify}
        canEscalateVerify={canEscalateVerify}
        canRequestSettlement={canRequestSettlement}
        submitting={submitting}
        sort={sort}
        onVerify={handleVerify}
        onEscalateVerify={handleEscalateVerify}
        onRequestEmergencySettlement={handleRequestEmergencySettlement}
      />
    </ErpListWorkspaceShell>
  );
}
