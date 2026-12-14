"use client";

import type {
  ProductDto,
  PurchaseOrderDetailDto,
  SupplierDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelPurchaseOrder,
  closePurchaseOrder,
  createPurchaseOrderWhatsappLink,
  downloadPurchaseOrderPdf,
  fetchInventoryProducts,
  fetchPurchaseOrderDetail,
  fetchSuppliers,
  sendPurchaseOrderEmail,
  submitPurchaseOrder,
  updatePurchaseOrder,
  type CreatePurchaseOrderWhatsappLinkPayload,
  type PurchaseOrderWhatsappLinkResult,
  type SendPurchaseOrderEmailPayload,
  type UpdatePurchaseOrderPayload,
} from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";

export function usePurchaseOrderDetail(poId: string) {
  const {
    context,
    tenantName,
    data: order,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    runMutation,
  } = useErpDocumentDetail<PurchaseOrderDetailDto>({
    documentId: poId,
    fetcher: fetchPurchaseOrderDetail,
    errorFallback: "Failed to load Purchase Order details.",
  });

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const editTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const cancelTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const closeTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const submitTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const printTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const emailTarget = useOverlayTarget<PurchaseOrderDetailDto>();
  const whatsappTarget = useOverlayTarget<PurchaseOrderDetailDto>();

  const canMutate = canOperationalMutate(context, "purchasing.create_po");
  const canReceiveGrn = canOperationalMutate(
    context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );
  const { downloadingPdf, handleDownloadPdf } = usePurchasingPdfDownload<PurchaseOrderDetailDto>({
    downloader: (po, filename) => downloadPurchaseOrderPdf(po.id, filename),
    getFilename: (po) => `${po.po_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Purchase Order PDF.",
  });

  const ensureEditMasterData = useCallback(async () => {
    if (suppliers.length > 0 && products.length > 0) return;
    const [supRes, prodRes] = await Promise.all([fetchSuppliers(), fetchInventoryProducts()]);
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
  }, [suppliers.length, products.length]);

  const handleOpenEdit = async (target: PurchaseOrderDetailDto) => {
    setModalError(null);
    await ensureEditMasterData();
    editTarget.openWith(target);
  };

  async function handleUpdate(targetPoId: string, payload: UpdatePurchaseOrderPayload): Promise<boolean> {
    return runMutation(() => updatePurchaseOrder(targetPoId, payload), {
      errorFallback: "Failed to update Purchase Order.",
      onSuccess: async () => { editTarget.close(); feedback.setNotice("Purchase Order draft updated."); await reload(); },
    });
  }

  async function handleCancel(targetPoId: string): Promise<boolean> {
    return runMutation(() => cancelPurchaseOrder(targetPoId), {
      errorFallback: "Failed to cancel Purchase Order.",
      onSuccess: async () => { cancelTarget.close(); feedback.setNotice("Purchase Order cancelled."); await reload(); },
    });
  }

  async function handleClose(targetPoId: string): Promise<boolean> {
    return runMutation(() => closePurchaseOrder(targetPoId), {
      errorFallback: "Failed to close Purchase Order.",
      onSuccess: async () => { closeTarget.close(); feedback.setNotice("Purchase Order closed."); await reload(); },
    });
  }

  async function handleConfirmSubmit(): Promise<void> {
    const target = submitTarget.target;
    if (!target) return;
    await runMutation(() => submitPurchaseOrder(target.id), {
      errorFallback: "Failed to submit Purchase Order for approval.",
      onSuccess: async () => { submitTarget.close(); feedback.setNotice(`PO ${target.po_number} submitted for approval.`); await reload(); },
    });
  }

  async function handleSendEmail(targetPoId: string, payload: SendPurchaseOrderEmailPayload): Promise<boolean> {
    return runMutation(() => sendPurchaseOrderEmail(targetPoId, payload), {
      errorFallback: "Failed to send Purchase Order email.",
      onSuccess: async (res) => {
        emailTarget.close();
        feedback.setNotice(`PO sent via email${res.data?.recipient_email ? ` to ${res.data.recipient_email}` : ""}.`);
        await reload();
      },
    });
  }

  async function handleCreateWhatsappLink(
    targetPoId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ): Promise<PurchaseOrderWhatsappLinkResult | null> {
    let generated: PurchaseOrderWhatsappLinkResult | null = null;
    await runMutation(() => createPurchaseOrderWhatsappLink(targetPoId, payload), {
      errorFallback: "Failed to create WhatsApp link.",
      onSuccess: async (res) => {
        generated = res.data ?? null;
        await reload();
      },
    });
    return generated;
  }

  const subtotal = useMemo(
    () => (order ? order.lines.reduce((sum, l) => sum + l.ordered_qty * l.unit_price, 0) : 0),
    [order],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(order?.total_amount ?? 0, subtotal),
    [order?.total_amount, subtotal],
  );

  return {
    order,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    suppliers,
    products,
    canMutate,
    canReceiveGrn,
    tenantName,
    isCancelled: order?.status === "CANCELLED",
    isApproved: order ? isPurchaseOrderApproved(order.status) : false,
    isReceivable: order ? order.status === "APPROVED" || order.status === "PARTIALLY_RECEIVED" : false,
    canCloseOrBill: order
      ? order.status === "APPROVED" ||
        order.status === "PARTIALLY_RECEIVED" ||
        order.status === "FULLY_RECEIVED"
      : false,
    subtotal,
    taxAmount,
    downloadingPdf,
    handleDownloadPdf,
    editTarget,
    cancelTarget,
    closeTarget,
    submitTarget,
    printTarget,
    emailTarget,
    whatsappTarget,
    handleOpenEdit,
    handleUpdate,
    handleCancel,
    handleClose,
    handleConfirmSubmit,
    handleSendEmail,
    handleCreateWhatsappLink,
  };
}
