"use client";

import type { ProductDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpListFilter } from "@/components/erp/shared/hooks/useErpListFilter";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelPurchaseOrder,
  createPurchaseOrderWhatsappLink,
  fetchInventoryProducts,
  fetchPurchaseOrders,
  fetchSuppliers,
  sendPurchaseOrderEmail,
  submitPurchaseOrder,
  updatePurchaseOrder,
  type CreatePurchaseOrderWhatsappLinkPayload,
  type PurchaseOrderWhatsappLinkResult,
  type SendPurchaseOrderEmailPayload,
  type UpdatePurchaseOrderPayload,
} from "@/lib/workspace/workspaceClient";
import {
  buildPoRedirectBanner,
  matchesPoSearch,
  PO_REDIRECT_KEYS,
  PO_STATUS_LABELS,
  resolvePoCleanHref,
  type PoStatusFilter,
} from "./purchaseOrdersWorkspaceUtils";

export { PO_STATUS_LABELS, type PoStatusFilter };

export function usePurchaseOrdersWorkspace() {
  const {
    context,
    branchParam,
    feedback,
    submitting,
    runMutation,
    executeMutation,
    mutation: { errorMessage: modalError, setErrorMessage: setModalError },
    redirectBanner,
  } = useErpWorkspaceWithRedirect({
    mutation: { errorTarget: "local" },
    redirect: {
      buildBanner: buildPoRedirectBanner,
      keysToStrip: PO_REDIRECT_KEYS,
      resolveCleanHref: resolvePoCleanHref,
    },
  });
  const { handleApiError } = feedback;

  const editTarget = useOverlayTarget<PurchaseOrderDto>();
  const cancelTarget = useOverlayTarget<PurchaseOrderDto>();
  const printTarget = useOverlayTarget<PurchaseOrderDto>();
  const emailTarget = useOverlayTarget<PurchaseOrderDto>();
  const whatsappTarget = useOverlayTarget<PurchaseOrderDto>();

  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const filter = useErpListFilter(orders, PO_STATUS_LABELS, matchesPoSearch);

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [poRes, supRes, prodRes] = await Promise.all([
        fetchPurchaseOrders({ branch_id: branchParam }),
        fetchSuppliers(),
        fetchInventoryProducts({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (poRes.ok && poRes.data) setOrders(poRes.data.data);
      else handleApiError(poRes.data, "Failed to load Purchase Orders.");
      if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleUpdate(poId: string, payload: UpdatePurchaseOrderPayload): Promise<boolean> {
    return runMutation(() => updatePurchaseOrder(poId, payload), {
      errorFallback: "Failed to update draft Purchase Order.",
      successNotice: "Draft Purchase Order updated.",
      onSuccess: async () => {
        editTarget.close();
        await reload();
      },
    });
  }

  async function handleCancel(poId: string): Promise<boolean> {
    return runMutation(() => cancelPurchaseOrder(poId), {
      errorFallback: "Failed to cancel draft Purchase Order.",
      successNotice: "Draft Purchase Order cancelled.",
      onSuccess: async () => {
        cancelTarget.close();
        await reload();
      },
    });
  }

  async function handleSendEmail(
    poId: string,
    payload: SendPurchaseOrderEmailPayload,
  ): Promise<boolean> {
    return runMutation(() => sendPurchaseOrderEmail(poId, payload), {
      errorFallback: "Failed to send Purchase Order email.",
      onSuccess: async (res) => {
        const recipient = res.data?.recipient_email ?? payload.recipient_email ?? "supplier";
        emailTarget.close();
        feedback.setNotice(`Purchase Order PDF sent to ${recipient}.`);
        await reload();
      },
    });
  }

  async function handleSubmit(poId: string) {
    await runMutation(() => submitPurchaseOrder(poId), {
      errorFallback: "Failed to submit PO for approval.",
      errorTarget: "feedback",
      successNotice: "Purchase Order submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleCreateWhatsappLink(
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ): Promise<PurchaseOrderWhatsappLinkResult | null> {
    const res = await executeMutation(() => createPurchaseOrderWhatsappLink(poId, payload), {
      errorFallback: "Failed to generate the WhatsApp PDF link.",
      onSuccess: async (okRes) => {
        feedback.setNotice(
          okRes.data?.recipient_phone
            ? `Signed PDF link ready to share on WhatsApp (${okRes.data.recipient_phone}).`
            : "Signed PO PDF link created and ready to share.",
        );
        await reload();
      },
    });
    return res?.data ?? null;
  }

  const tenantName =
    context?.tenant?.legal_name || context?.tenant?.display_name || "JapraERP";

  return {
    feedback,
    redirectBanner,
    filter,
    suppliers,
    products,
    loading,
    submitting,
    canMutate,
    tenantName,
    modalError,
    setModalError,
    editTarget,
    cancelTarget,
    printTarget,
    emailTarget,
    whatsappTarget,
    handleUpdate,
    handleCancel,
    handleSendEmail,
    handleSubmit,
    handleCreateWhatsappLink,
  };
}
