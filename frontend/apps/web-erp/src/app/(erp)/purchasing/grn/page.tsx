"use client";

import type { GoodsReceivedNoteDto, PurchaseOrderDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { GrnFormCard } from "@/components/erp/purchasing/GrnFormCard";
import { GrnsTable } from "@/components/erp/purchasing/GrnsTable";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { fetchGrns, fetchPurchaseOrders, recordGrn } from "@/lib/workspace/workspaceClient";

export default function PurchasingGrnPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [grns, setGrns] = useState<GoodsReceivedNoteDto[]>([]);
  const [receivableOrders, setReceivableOrders] = useState<PurchaseOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      (context.user.permissions.includes("purchasing.receive_grn") ||
        context.user.permissions.includes("inventory.receive_stock")),
  );

  const loadData = useCallback(async () => {
    const [grnRes, poRes] = await Promise.all([
      fetchGrns(branchParam),
      fetchPurchaseOrders({ branch_id: branchParam, receivable_only: "true" }),
    ]);
    if (grnRes.ok && grnRes.data) setGrns(grnRes.data.data);
    else handleApiError(grnRes.data, "Failed to load GRN records.");
    if (poRes.ok && poRes.data) setReceivableOrders(poRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchGrns(branchParam),
      fetchPurchaseOrders({ branch_id: branchParam, receivable_only: "true" }),
    ]).then(([grnRes, poRes]) => {
      if (!active) return;
      if (grnRes.ok && grnRes.data) setGrns(grnRes.data.data);
      else handleApiError(grnRes.data, "Failed to load GRN records.");
      if (poRes.ok && poRes.data) setReceivableOrders(poRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleRecord(payload: Parameters<typeof recordGrn>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await recordGrn({ ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to post Goods Received Note.");
      return false;
    }
    feedback.setNotice("GRN posted — PSAK 202 Moving Average & balanced GL journal updated.");
    await loadData();
    return true;
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Warehouse Receiving"
        title="Goods Received Notes (GRN)"
        description="Physical intake against APPROVED Purchase Orders with Anti-Self-GRN SoD and Over-Received protection."
      />
      <PurchasingSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {canMutate ? (
        <GrnFormCard receivableOrders={receivableOrders} submitting={submitting} onRecord={handleRecord} />
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading GRNs...
        </div>
      ) : (
        <GrnsTable grns={grns} />
      )}
    </div>
  );
}
