"use client";

import type { BranchTransferDto, ProductDto } from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { InventorySubNav } from "@/components/erp/inventory/InventorySubNav";
import { TransferFormCard } from "@/components/erp/inventory/TransferFormCard";
import { TransfersTable } from "@/components/erp/inventory/TransfersTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  createBranchTransfer,
  dispatchBranchTransfer,
  fetchBranchTransfers,
  fetchInventoryProducts,
  receiveBranchTransfer,
} from "@/lib/workspace/workspaceClient";

export default function InventoryTransfersPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [transfers, setTransfers] = useState<BranchTransferDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = Boolean(
    context &&
      (!context.user.is_tenant_admin || context.tenant?.status === "TRIAL") &&
      context.user.permissions.includes("inventory.branch_transfer"),
  );

  const branches = useMemo(
    () =>
      (context?.organization.business_units ?? []).flatMap((u) =>
        u.branches.map((b) => ({ id: b.id, name: b.name, code: b.code, unitName: u.name })),
      ),
    [context],
  );

  const loadData = useCallback(async () => {
    const [trfRes, prodRes] = await Promise.all([
      fetchBranchTransfers(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]);
    if (trfRes.ok && trfRes.data) setTransfers(trfRes.data.data);
    else handleApiError(trfRes.data, "Failed to load branch transfers.");
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    setLoading(false);
  }, [branchParam, handleApiError]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchBranchTransfers(branchParam),
      fetchInventoryProducts({ branch_id: branchParam }),
    ]).then(([trfRes, prodRes]) => {
      if (!active) return;
      if (trfRes.ok && trfRes.data) setTransfers(trfRes.data.data);
      else handleApiError(trfRes.data, "Failed to load branch transfers.");
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [branchParam, handleApiError]);

  async function handleCreate(payload: Parameters<typeof createBranchTransfer>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createBranchTransfer({ ...payload, origin_branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to create branch transfer.");
      return false;
    }
    feedback.setNotice("Branch transfer created.");
    await loadData();
    return true;
  }

  async function handleDispatch(transferId: string) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await dispatchBranchTransfer(transferId);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to dispatch transfer.");
    feedback.setNotice("Transfer dispatched and Due From clearing GL posted.");
    await loadData();
  }

  async function handleReceive(
    transferId: string,
    payload: Parameters<typeof receiveBranchTransfer>[1],
  ) {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await receiveBranchTransfer(transferId, payload);
    setSubmitting(false);
    if (!res.ok) return feedback.handleApiError(res.data, "Failed to receive transfer.");
    feedback.setNotice("Transfer received and Due To clearing GL posted.");
    await loadData();
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Inventory · Inter-Branch Logistics"
        title="Branch Transfers"
        description="Internal unit transfers, inter-unit requisitions (Business+), emergency BAP relocations, and shortage/excess resolution."
      />
      <InventorySubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {canMutate ? (
        <TransferFormCard branches={branches} products={products} submitting={submitting} onCreate={handleCreate} />
      ) : null}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading transfers...
        </div>
      ) : (
        <TransfersTable
          transfers={transfers}
          canMutate={canMutate}
          submitting={submitting}
          onDispatch={handleDispatch}
          onReceive={handleReceive}
        />
      )}
    </div>
  );
}
