"use client";

import type { SupplierDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { SupplierFormCard } from "@/components/erp/purchasing/SupplierFormCard";
import { SuppliersTable } from "@/components/erp/purchasing/SuppliersTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { createSupplier, fetchSuppliers } from "@/lib/workspace/workspaceClient";

export default function PurchasingSuppliersPage() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [search, setSearch] = useState("");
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
    const res = await fetchSuppliers(search.trim() || undefined);
    if (res.ok && res.data) setSuppliers(res.data.data);
    else handleApiError(res.data, "Failed to load suppliers.");
    setLoading(false);
  }, [search, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchSuppliers(search.trim() || undefined).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setSuppliers(res.data.data);
      else handleApiError(res.data, "Failed to load suppliers.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [search, handleApiError]);

  async function handleCreate(payload: Parameters<typeof createSupplier>[0]): Promise<boolean> {
    feedback.clearFeedback();
    setSubmitting(true);
    const res = await createSupplier({ ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to register supplier.");
      return false;
    }
    feedback.setNotice(`Supplier ${payload.code.toUpperCase()} registered.`);
    await loadData();
    return true;
  }

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Vendor Master"
        title="Suppliers"
        description="Vendor directory, payment terms, NPWP, and SoD-governed disbursement bank accounts."
        actions={
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter code / name..."
            className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink"
          />
        }
      />
      <PurchasingSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />
      {canMutate ? <SupplierFormCard submitting={submitting} onCreate={handleCreate} /> : null}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading suppliers...
        </div>
      ) : (
        <SuppliersTable suppliers={suppliers} />
      )}
    </div>
  );
}
