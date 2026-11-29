"use client";

import { useRouter } from "next/navigation";
import { QuotationEmailModal } from "@/components/erp/sales/QuotationEmailModal";
import { QuotationPrintModal } from "@/components/erp/sales/QuotationPrintModal";
import { QuotationWhatsappModal } from "@/components/erp/sales/QuotationWhatsappModal";
import { QuotationsList } from "@/components/erp/sales/QuotationsList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  useQuotationsWorkspace,
  type QuotationStatusFilter,
} from "@/components/erp/sales/useQuotationsWorkspace";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ErpListWorkspaceShell";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ErpSuspenseBoundary";

function QuotationsWorkspaceContent() {
  const router = useRouter();
  const ws = useQuotationsWorkspace();
  const { feedback, filter } = ws;

  return (
    <ErpListWorkspaceShell<QuotationStatusFilter>
      title="Sales Quotations"
      description="Draft B2B quotes, track validity, and convert accepted quotes into Sales Orders."
      search={{
        id: "quotation-search",
        name: "quotation_search",
        ariaLabel: "Filter sales quotations by quotation number, customer, branch, or SKU",
        value: filter.search,
        onChange: filter.setSearch,
        placeholder: "Filter SQ / customer / SKU...",
      }}
      createAction={{
        href: "/sales/quotations/create",
        label: "Create Quotation",
        visible: ws.canMutate,
      }}
      subNav={<SalesSubNav />}
      tabs={{
        ariaLabel: "Filter Sales Quotations by status",
        activeKey: filter.statusFilter,
        onChange: filter.setStatusFilter,
        items: filter.statusTabs,
      }}
      feedback={feedback}
      redirectBanner={ws.redirectBanner}
      loading={ws.loading}
      loadingMessage="Loading quotations..."
      overlays={
        <>
          <QuotationPrintModal
            open={ws.printTarget.open}
            quotation={ws.printTarget.target}
            tenantName={ws.tenantName}
            onClose={ws.printTarget.close}
            onExited={ws.printTarget.clear}
          />

          <QuotationEmailModal
            open={ws.emailTarget.open}
            quotation={ws.emailTarget.target}
            tenantName={ws.tenantName}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.emailTarget.close();
            }}
            onExited={ws.emailTarget.clear}
            onSend={ws.handleSendEmail}
          />

          <QuotationWhatsappModal
            open={ws.whatsappTarget.open}
            quotation={ws.whatsappTarget.target}
            submitting={ws.submitting}
            errorMessage={ws.modalError}
            onClose={() => {
              ws.setModalError(null);
              ws.whatsappTarget.close();
            }}
            onExited={ws.whatsappTarget.clear}
            onGenerateLink={ws.handleCreateWhatsappLink}
          />
        </>
      }
    >
      <QuotationsList
        quotations={filter.filteredItems}
        isFiltered={filter.isFiltered}
        canMutate={ws.canMutate}
        submitting={ws.submitting}
        onPrintQuotation={(sq) => ws.printTarget.openWith(sq)}
        onWhatsappQuotation={(sq) => {
          ws.setModalError(null);
          ws.whatsappTarget.openWith(sq);
        }}
        onEmailQuotation={(sq) => {
          ws.setModalError(null);
          ws.emailTarget.openWith(sq);
        }}
        onStatusTransition={ws.handleStatusTransition}
        onConvert={ws.handleConvert}
        onViewOrders={() => router.push("/sales/orders")}
      />
    </ErpListWorkspaceShell>
  );
}

export function QuotationsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading quotations...">
      <QuotationsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
