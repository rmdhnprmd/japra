"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { SupplierBillFormCard } from "@/components/erp/purchasing/SupplierBillFormCard";
import { SupplierBillsTable } from "@/components/erp/purchasing/SupplierBillsTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  createSupplierBill,
  fetchPurchaseOrders,
  fetchSupplierBills,
  fetchSuppliers,
  submitSupplierBill,
} from "@/lib/workspace/workspaceClient";

export default function PurchasingBillsPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [bills, setBills] = useState<SupplierBillDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("purchasing.create_po"),
  );

  const loadData = useCallback(async () => {
    const [billRes, supRes, poRes] = await Promise.all([
      fetchSupplierBills(branchParam),
      fetchSuppliers(),
      fetchPurchaseOrders({ branch_id: branchParam }),
    ]);
    if (billRes.ok && billRes.data) setBills(billRes.data.data);
    else handleApiError(billRes.data, "Failed to load Supplier Bills.");
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSupplierBills(branchParam),
      fetchSuppliers(),
      fetchPurchaseOrders({ branch_id: branchParam }),
    ]).then(([billRes, supRes, poRes]) => {
      if (!active) return;
      if (billRes.ok && billRes.data) setBills(billRes.data.data);
      else handleApiError(billRes.data, "Failed to load Supplier Bills.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(payload: Parameters<typeof createSupplierBill>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createSupplierBill({ ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create Supplier Bill.");
      return false;
    }
    feedback.setNotice("Supplier Bill draft created.");
    await loadData();
    return true;
  }

  async function handleSubmit(billId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await submitSupplierBill(billId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to submit bill for verification.");
    feedback.setNotice("Supplier Bill handed off to Finance for 3-Way Match Verification.");
    await loadData();
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · AP Handoff"
        title="Supplier Bills"
        description="Draft vendor invoices with Faktur Pajak metadata and submit to Accountant 3-Way Match queue."
      />
      <PurchasingSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {canMutate ? (
        <SupplierBillFormCard
          suppliers={suppliers}
          orders={orders}
          submitting={submitting}
          onCreate={handleCreate}
        />
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading Supplier Bills...
        </div>
      ) : (
        <SupplierBillsTable
          bills={bills}
          canSubmit={canMutate}
          submitting={submitting}
          onSubmitBill={handleSubmit}
        />
      )}
    </div>
  );
}
