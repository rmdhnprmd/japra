"use client";

import type { PurchaseOrderDto, SupplierBillDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelSupplierBill,
  fetchPurchaseOrders,
  fetchSupplierBills,
  fetchSuppliers,
  submitSupplierBill,
  updateSupplierBill,
  type UpdateSupplierBillPayload,
} from "@/lib/workspace/workspaceClient";
import {
  BILL_REDIRECT_KEYS,
  BILL_STATUS_LABELS,
  buildBillRedirectBanner,
  matchesBillSearch,
  resolveBillCleanHref,
  type BillStatusFilter,
} from "./supplierBillsWorkspaceUtils";

export { BILL_STATUS_LABELS, type BillStatusFilter };

/**
 * Coordinates data loading, filtering, modal state, and mutations for Supplier Bills.
 */
export function useSupplierBillsWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildBillRedirectBanner,
      keysToStrip: BILL_REDIRECT_KEYS,
      resolveCleanHref: resolveBillCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<SupplierBillDto>();
  const cancelTarget = useOverlayTarget<SupplierBillDto>();
  const submitTarget = useOverlayTarget<SupplierBillDto>();

  const [bills, setBills] = useState<SupplierBillDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);

  const filter = useErpListFilter(bills, BILL_STATUS_LABELS, matchesBillSearch);

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [billRes, supRes, poRes] = await Promise.all([
        fetchSupplierBills(branchParam),
        fetchSuppliers(),
        fetchPurchaseOrders({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (billRes.ok && billRes.data) setBills(billRes.data.data);
      else handleApiError(billRes.data, "Failed to load Supplier Bills.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleUpdate(
    billId: string,
    payload: UpdateSupplierBillPayload,
  ): Promise<boolean> {
    return runMutation(() => updateSupplierBill(billId, payload), {
      errorFallback: "Failed to update draft Supplier Bill.",
      successNotice: "Draft Supplier Bill updated.",
      onSuccess: async () => {
        editTarget.close();
        await reload();
      },
    });
  }

  async function handleCancel(billId: string): Promise<boolean> {
    return runMutation(() => cancelSupplierBill(billId), {
      errorFallback: "Failed to cancel draft Supplier Bill.",
      successNotice: "Draft Supplier Bill cancelled.",
      onSuccess: async () => {
        cancelTarget.close();
        await reload();
      },
    });
  }

  async function handleConfirmSubmit() {
    const bill = submitTarget.target;
    if (!bill) return;
    await runMutation(() => submitSupplierBill(bill.id), {
      errorFallback: "Failed to submit bill for verification.",
      successNotice: "Supplier Bill handed off to Finance for 3-Way Match Verification.",
      onSuccess: async () => {
        submitTarget.close();
        await reload();
      },
    });
  }

  return {
    feedback,
    redirectBanner,
    filter,
    suppliers,
    orders,
    loading,
    submitting,
    canMutate,
    modalError,
    setModalError,
    editTarget,
    cancelTarget,
    submitTarget,
    handleUpdate,
    handleCancel,
    handleConfirmSubmit,
  };
}
