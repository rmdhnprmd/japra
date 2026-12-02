"use client";

import type { SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useDebouncedValue } from "@/components/erp/shared/hooks/useDebouncedValue";
import { createCreatedRedirectBannerBuilder } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  deleteSupplier,
  fetchSuppliers,
  updateSupplier,
  type UpdateSupplierPayload,
} from "@/lib/workspace/workspaceClient";
import { PurchasingSubNav } from "../PurchasingSubNav";
import { SupplierDeleteModal } from "./SupplierDeleteModal";
import { SupplierEditModal } from "./SupplierEditModal";
import { SuppliersTable } from "./SuppliersTable";

const REDIRECT_KEYS = ["created"] as const;
const resolveCleanHref = () => "/purchasing/suppliers";
const buildRedirectBanner = createCreatedRedirectBannerBuilder(
  (created) => `Supplier ${created} registered.`,
);

function SuppliersWorkspaceContent() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
      redirect: {
        buildBanner: buildRedirectBanner,
        keysToStrip: REDIRECT_KEYS,
        resolveCleanHref,
      },
    });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<SupplierDto>();
  const deleteTarget = useOverlayTarget<SupplierDto>();
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchSuppliers(debouncedSearch.trim() || undefined);
      if (!isCurrent()) return;
      if (res.ok && res.data) setSuppliers(res.data.data);
      else handleApiError(res.data, "Failed to load suppliers.");
    },
    [debouncedSearch, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleUpdate(
    supplierId: string,
    payload: UpdateSupplierPayload,
  ): Promise<boolean> {
    return runMutation(
      () => updateSupplier(supplierId, { ...payload, branch_id: branchParam }),
      {
        errorFallback: "Failed to update supplier.",
        onSuccess: async (res) => {
          const supplierCode = res.data?.data.code ?? editTarget.target?.code ?? "";
          feedback.setNotice(
            res.data?.bank_change_submitted
              ? `Supplier ${supplierCode} updated. Bank account change submitted to Approval Inbox.`
              : `Supplier ${supplierCode} updated.`,
          );
          editTarget.close();
          await reload();
        },
      },
    );
  }

  async function handleDelete(supplierId: string): Promise<boolean> {
    const supplierCode = deleteTarget.target?.code ?? "";
    return runMutation(() => deleteSupplier(supplierId, branchParam), {
      errorFallback: "Failed to delete supplier.",
      successNotice: `Supplier ${supplierCode} deleted.`,
      onSuccess: async () => {
        deleteTarget.close();
        await reload();
      },
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Suppliers"
      description="Vendor directory, payment terms, NPWP, and SoD-governed disbursement bank accounts."
      search={{
        id: "supplier-search",
        name: "supplier_search",
        ariaLabel: "Filter suppliers by code or name",
        value: search,
        onChange: setSearch,
        placeholder: "Filter code / name...",
        containerClassName: "sm:w-60",
      }}
      createAction={{
        href: "/purchasing/suppliers/create",
        label: "Add Supplier",
        visible: canMutate,
      }}
      subNav={<PurchasingSubNav />}
      feedback={feedback}
      redirectBanner={redirectBanner}
      loading={loading}
      loadingMessage="Loading suppliers..."
      overlays={
        <>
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
        </>
      }
    >
      <SuppliersTable
        suppliers={suppliers}
        canMutate={canMutate}
        isFiltered={Boolean(debouncedSearch.trim())}
        onEdit={(supplier) => {
          feedback.clearFeedback();
          clearRedirectBanner();
          editTarget.openWith(supplier);
        }}
        onDelete={(supplier) => {
          feedback.clearFeedback();
          clearRedirectBanner();
          deleteTarget.openWith(supplier);
        }}
      />
    </ErpListWorkspaceShell>
  );
}

export function SuppliersWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading suppliers...">
      <SuppliersWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
