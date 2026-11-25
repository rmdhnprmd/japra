"use client";

import type { CreditNoteDto, ProductDto, SalesInvoiceDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { CreditNoteFormCard } from "@/components/erp/sales/CreditNoteFormCard";
import { CreditNotesList } from "@/components/erp/sales/CreditNotesList";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import {
  canOperationalMutate,
  hasWorkspacePermission,
  resolveBranchParam,
} from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  createCreditNote,
  fetchCreditNotes,
  fetchInventoryProducts,
  fetchSalesInvoices,
  postCreditNoteReversal,
  submitCreditNote,
} from "@/lib/workspace/workspaceClient";

export function CreditNotesWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [notes, setNotes] = useState<CreditNoteDto[]>([]);
  const [invoices, setInvoices] = useState<SalesInvoiceDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const branchParam = resolveBranchParam(selectedScope);
  const canCreate = canOperationalMutate(context, "sales.create_order", "sales.create_invoice");
  const canPost = hasWorkspacePermission(context, "sales.verify_ar", "sales.create_invoice");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [cnRes, invRes, prodRes] = await Promise.all([
        fetchCreditNotes(branchParam),
        fetchSalesInvoices(branchParam),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (cnRes.ok && cnRes.data) setNotes(cnRes.data.data);
      else handleApiError(cnRes.data, "Failed to load Credit Notes.");
      if (invRes.ok && invRes.data) {
        setInvoices(invRes.data.data.filter((i) => !["DRAFT", "VOIDED"].includes(i.status)));
      }
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreate(
    payload: Omit<Parameters<typeof createCreditNote>[0], "branch_id">,
  ) {
    return runMutation(() => createCreditNote({ branch_id: branchParam, ...payload }), {
      errorFallback: "Failed to create Credit Note.",
      onSuccess: async () => {
        feedback.setNotice("Credit Note draft created.");
        await reload();
      },
    });
  }

  async function handleSubmitCn(cnId: string) {
    await runMutation(() => submitCreditNote(cnId), {
      errorFallback: "Failed to submit Credit Note.",
      onSuccess: async () => {
        feedback.setNotice("Credit Note submitted to Approval Inbox.");
        await reload();
      },
    });
  }

  async function handlePostReversal(cnId: string) {
    await runMutation(() => postCreditNoteReversal(cnId), {
      errorFallback: "Failed to post Credit Note AR reversal.",
      onSuccess: async () => {
        feedback.setNotice(
          "Credit Note AR reversal posted (Debit 4102 Sales Returns, Credit 1120 AR).",
        );
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Sales Returns & Adjustments"
        title="Credit Notes"
        description="Submit return/price-adjustment Credit Notes for approval, Warehouse return stock receipt, and Accountant AR reversal."
      />
      <SalesSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canCreate ? (
        <CreditNoteFormCard
          invoices={invoices}
          products={products}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading Credit Notes..." />
      ) : (
        <CreditNotesList
          notes={notes}
          canCreate={canCreate}
          canPost={canPost}
          submitting={submitting}
          onSubmitCn={handleSubmitCn}
          onPostReversal={handlePostReversal}
        />
      )}
    </div>
  );
}
