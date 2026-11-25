"use client";

import type { CustomerDto, ProductDto, SalesQuotationDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { QuotationFormCard } from "@/components/erp/sales/QuotationFormCard";
import { QuotationsList } from "@/components/erp/sales/QuotationsList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { canOperationalMutate, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  convertQuotationToSalesOrder,
  createSalesQuotation,
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesQuotations,
  updateSalesQuotation,
} from "@/lib/workspace/workspaceClient";

export function QuotationsWorkspace() {
  const router = useRouter();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [quotations, setQuotations] = useState<SalesQuotationDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canMutate = canOperationalMutate(context, "sales.create_order");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [sqRes, custRes, prodRes] = await Promise.all([
        fetchSalesQuotations(branchParam),
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (sqRes.ok && sqRes.data) setQuotations(sqRes.data.data);
      else handleApiError(sqRes.data, "Failed to load quotations.");
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(
    payload: Omit<Parameters<typeof createSalesQuotation>[0], "branch_id">,
  ) {
    return runMutation(() => createSalesQuotation({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to create quotation.",
      onSuccess: async () => {
        feedback.setNotice("Sales Quotation draft created.");
        await reload();
      },
    });
  }

  async function handleStatusTransition(
    quotationId: string,
    status: "SENT" | "ACCEPTED" | "REJECTED",
  ) {
    await runMutation(() => updateSalesQuotation(quotationId, { status }), {
      errorFallback: "Failed to update quotation status.",
      onSuccess: async () => {
        feedback.setNotice(`Quotation updated to ${status}.`);
        await reload();
      },
    });
  }

  async function handleConvert(quotationId: string) {
    await runMutation(
      () => convertQuotationToSalesOrder(quotationId, { payment_terms_type: "CREDIT" }),
      {
        errorFallback: "Failed to convert quotation to Sales Order.",
        onSuccess: async (res) => {
          feedback.setNotice(
            `Converted to Sales Order ${res.data?.sales_order.so_number ?? ""}.`,
          );
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="B2B Sales Pipeline"
        title="Sales Quotations"
        description="Draft B2B quotes, track validity, and convert accepted quotes into Sales Orders."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canMutate ? (
        <QuotationFormCard
          customers={customers}
          products={products}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading quotations..." />
      ) : (
        <QuotationsList
          quotations={quotations}
          canMutate={canMutate}
          submitting={submitting}
          onStatusTransition={handleStatusTransition}
          onConvert={handleConvert}
          onViewOrders={() => router.push("/sales/orders")}
        />
      )}
    </div>
  );
}
