"use client";

import type { SupplierDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { SupplierDeleteModal } from "@/components/erp/purchasing/SupplierDeleteModal";
import { SupplierEditModal } from "@/components/erp/purchasing/SupplierEditModal";
import { SuppliersTable } from "@/components/erp/purchasing/SuppliersTable";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { useOverlayTarget } from "@/components/erp/shared/ErpOverlay";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { canOperationalMutate } from "@/components/erp/shared/erpPermissions";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import {
  deleteSupplier,
  fetchSuppliers,
  updateSupplier,
  type UpdateSupplierPayload,
} from "@/lib/workspace/workspaceClient";

function buildRedirectNotice(searchParams: URLSearchParams): string | null {
  const created = searchParams.get("created");
  if (!created) return null;
  return `Supplier ${created} registered.`;
}

function PurchasingSuppliersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [redirectNotice, setRedirectNotice] = useState(() => buildRedirectNotice(searchParams));
  const editTarget = useOverlayTarget<SupplierDto>();
  const deleteTarget = useOverlayTarget<SupplierDto>();
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { handleApiError } = feedback;
  const branchParam = selectedScope === "ALL" ? undefined : selectedScope;
  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  useEffect(() => {
    if (searchParams.has("created")) {
      router.replace("/purchasing/suppliers", { scroll: false });
    }
  }, [router, searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadData = useCallback(async () => {
    const res = await fetchSuppliers(debouncedSearch.trim() || undefined);
    if (res.ok && res.data) setSuppliers(res.data.data);
    else handleApiError(res.data, "Failed to load suppliers.");
    setLoading(false);
  }, [debouncedSearch, handleApiError]);

  useEffect(() => {
    let active = true;
    fetchSuppliers(debouncedSearch.trim() || undefined).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setSuppliers(res.data.data);
      else handleApiError(res.data, "Failed to load suppliers.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [debouncedSearch, handleApiError]);

  async function handleUpdate(
    supplierId: string,
    payload: UpdateSupplierPayload,
  ): Promise<boolean> {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setSubmitting(true);
    const res = await updateSupplier(supplierId, { ...payload, branch_id: branchParam });
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to update supplier.");
      return false;
    }
    const supplierCode = res.data?.data.code ?? editTarget.target?.code ?? "";
    if (res.data?.bank_change_submitted) {
      feedback.setNotice(
        `Supplier ${supplierCode} updated. Bank account change submitted to Approval Inbox.`,
      );
    } else {
      feedback.setNotice(`Supplier ${supplierCode} updated.`);
    }
    editTarget.close();
    await loadData();
    return true;
  }

  async function handleDelete(supplierId: string): Promise<boolean> {
    feedback.clearFeedback();
    setRedirectNotice(null);
    setSubmitting(true);
    const res = await deleteSupplier(supplierId, branchParam);
    setSubmitting(false);
    if (!res.ok) {
      feedback.handleApiError(res.data, "Failed to delete supplier.");
      return false;
    }
    const supplierCode = deleteTarget.target?.code ?? "";
    feedback.setNotice(`Supplier ${supplierCode} deleted.`);
    deleteTarget.close();
    await loadData();
    return true;
  }

  const activeNotice = feedback.notice ?? redirectNotice;

  return (
    <div className="space-y-5">
      <ErpPageHeader
        eyebrow="Purchasing · Vendor Master"
        title="Suppliers"
        description="Vendor directory, payment terms, NPWP, and SoD-governed disbursement bank accounts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="supplier-search"
              name="supplier_search"
              aria-label="Filter suppliers by code or name"
              type="search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter code / name..."
              className="min-h-9 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs text-ink sm:w-60"
            />
            {canMutate ? (
              <Link
                href="/purchasing/suppliers/create"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Add Supplier</span>
              </Link>
            ) : null}
          </div>
        }
      />
      <PurchasingSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={activeNotice}
      />
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
          Loading suppliers...
        </div>
      ) : (
        <SuppliersTable
          suppliers={suppliers}
          canMutate={canMutate}
          isFiltered={Boolean(debouncedSearch.trim())}
          onEdit={(supplier) => {
            feedback.clearFeedback();
            setRedirectNotice(null);
            editTarget.openWith(supplier);
          }}
          onDelete={(supplier) => {
            feedback.clearFeedback();
            setRedirectNotice(null);
            deleteTarget.openWith(supplier);
          }}
        />
      )}
      <SupplierEditModal
        open={editTarget.open}
        supplier={editTarget.target}
        submitting={submitting}
        errorMessage={feedback.errorMessage}
        onClose={editTarget.close}
        onExited={editTarget.clear}
        onSubmit={handleUpdate}
      />
      <SupplierDeleteModal
        open={deleteTarget.open}
        supplier={deleteTarget.target}
        submitting={submitting}
        errorMessage={feedback.errorMessage}
        onClose={deleteTarget.close}
        onExited={deleteTarget.clear}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default function PurchasingSuppliersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
            Loading suppliers...
          </div>
        }
      >
        <PurchasingSuppliersContent />
      </Suspense>
    </ErpRouteGuard>
  );
}
