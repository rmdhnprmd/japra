"use client";

import { Wallet } from "lucide-react";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { cn } from "@/lib/utils";
import { CustomerReceiptsTable } from "./CustomerReceiptsTable";
import {
  type ReceiptFilterTab,
  useCustomerReceiptsWorkspace,
} from "./useCustomerReceiptsWorkspace";

function CustomerReceiptsWorkspaceContent() {
  const vm = useCustomerReceiptsWorkspace();

  return (
    <ErpListWorkspaceShell<ReceiptFilterTab>
      title="Customer Receipts & Deposits"
      description="Record single or multi-invoice lump-sum customer transfers and pre-invoice Sales Order deposits (Uang Muka / DP)."
      search={{
        id: "customer-receipt-search",
        name: "customer_receipt_search",
        ariaLabel:
          "Filter receipts by RCV number, transfer reference, customer, invoice, or SO",
        value: vm.filter.search,
        onChange: vm.filter.setSearch,
        placeholder: "Filter RCV / Ref / Customer / Invoice / SO...",
        containerClassName: "sm:w-80",
      }}
      createAction={{
        href: "/sales/receipts/create",
        label: "Record Receipt / Deposit",
        visible: vm.canCreateReceipt,
      }}
      refreshAction={{
        refreshing: vm.loading,
        disabled: vm.loading,
        onClick: () => void vm.reload(),
        ariaLabel: "Refresh customer receipts",
      }}
      exportAction={{
        exporting: vm.exportingCsv,
        disabled: vm.loading || vm.exportingCsv,
        onClick: () => void vm.handleExportCsv(),
      }}
      actionsPlacement="sheet"
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter receipts by type",
        activeKey: vm.filter.statusFilter,
        onChange: vm.filter.setStatusFilter,
        items: vm.filter.statusTabs,
      }}
      feedback={vm.feedback}
      beforeContent={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ErpButton
            variant="surface"
            size="sm"
            rounded="full"
            onClick={() => vm.setUnallocatedOnly((prev) => !prev)}
            className={cn(
              "py-1",
              vm.unallocatedOnly
                ? "border-accent/50 bg-accent/10 text-accent hover:border-accent/60 hover:bg-accent/15"
                : "border-line bg-surface-2/40 text-muted hover:border-line-strong hover:bg-surface-2/60 hover:text-ink",
            )}
          >
            <Wallet className="size-3.5" aria-hidden />
            <span>Has Unallocated Credit (2115)</span>
            <span className="rounded-full bg-surface px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-ink">
              {vm.unallocatedCount}
            </span>
          </ErpButton>
        </div>
      }
      loading={vm.loading}
      loadingMessage="Loading Customer Receipts..."
      pagination={{
        pagination: vm.filter.paginationMeta,
        onPageChange: vm.filter.setPage,
        onPerPageChange: vm.filter.setPerPage,
        disabled: vm.loading,
      }}
    >
      <CustomerReceiptsTable
        receipts={vm.receipts}
        isFiltered={vm.filter.isFiltered || vm.unallocatedOnly}
        sortKey={vm.filter.sortKey}
        sortDir={vm.filter.sortDir}
        onToggleSort={vm.filter.toggleSort}
        downloadingId={vm.downloadingId}
        onDownloadPdf={(rcpt) => void vm.handleDownloadPdf(rcpt)}
      />
    </ErpListWorkspaceShell>
  );
}

export function CustomerReceiptsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Customer Receipts...">
      <CustomerReceiptsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
