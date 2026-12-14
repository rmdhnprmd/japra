"use client";

import type {
  ProductDto,
  PurchaseRequisitionDetailDto,
  SupplierDto,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type {
  ConvertRequisitionToPoPayload,
  UpsertPurchaseRequisitionPayload,
} from "@/lib/workspace/client/purchasing/requisitions";
import {
  cancelPurchaseRequisition,
  convertPurchaseRequisitionToPo,
  downloadPurchaseRequisitionPdf,
  fetchInventoryProducts,
  fetchPurchaseRequisitionDetail,
  fetchSuppliers,
  submitPurchaseRequisition,
  updatePurchaseRequisition,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";

export function useRequisitionDetail(prId: string) {
  const router = useRouter();
  const {
    context,
    data: requisition,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    runMutation,
  } = useErpDocumentDetail<PurchaseRequisitionDetailDto>({
    documentId: prId,
    fetcher: fetchPurchaseRequisitionDetail,
    errorFallback: "Failed to load Purchase Requisition details.",
  });

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);

  const editTarget = useOverlayTarget<PurchaseRequisitionDetailDto>();
  const printTarget = useOverlayTarget<PurchaseRequisitionDetailDto>();

  const canMutate = canOperationalMutate(context, "purchasing.create_po");

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<PurchaseRequisitionDetailDto>({
      downloader: (pr, filename) => downloadPurchaseRequisitionPdf(pr.id, filename),
      getFilename: (pr) => `${pr.pr_number}.pdf`,
      onError: (msg) => feedback.setErrorMessage(msg),
      fallbackError: "Failed to download Purchase Requisition PDF.",
    });

  const ensureMasterData = useCallback(async () => {
    const [supRes, prodRes] = await Promise.all([
      suppliers.length > 0 ? Promise.resolve(null) : fetchSuppliers(),
      products.length > 0 ? Promise.resolve(null) : fetchInventoryProducts(),
    ]);
    if (supRes?.ok && supRes.data) setSuppliers(supRes.data.data);
    if (prodRes?.ok && prodRes.data) setProducts(prodRes.data.data);
  }, [products.length, suppliers.length]);

  async function handleOpenEdit(target: PurchaseRequisitionDetailDto) {
    setModalError(null);
    await ensureMasterData();
    editTarget.openWith(target);
  }

  async function handleOpenConvert() {
    setModalError(null);
    await ensureMasterData();
    setConvertOpen(true);
  }

  async function handleUpdateDraft(
    targetPrId: string,
    payload: Omit<UpsertPurchaseRequisitionPayload, "branch_id">,
  ): Promise<boolean> {
    return runMutation(() => updatePurchaseRequisition(targetPrId, payload), {
      errorFallback: "Failed to update draft requisition.",
      onSuccess: async () => {
        editTarget.close();
        feedback.setNotice("Purchase Requisition draft updated.");
        await reload();
      },
    });
  }

  async function handleSubmitForApproval() {
    if (!requisition) return;
    await runMutation(() => submitPurchaseRequisition(requisition.id), {
      errorFallback: "Failed to submit Purchase Requisition.",
      onSuccess: async () => {
        feedback.setNotice(`PR ${requisition.pr_number} submitted for approval.`);
        await reload();
      },
    });
  }

  async function handleConfirmCancel() {
    if (!requisition) return;
    await runMutation(() => cancelPurchaseRequisition(requisition.id), {
      errorFallback: "Failed to cancel Purchase Requisition.",
      onSuccess: async () => {
        setCancelConfirmOpen(false);
        feedback.setNotice(`PR ${requisition.pr_number} cancelled.`);
        await reload();
      },
    });
  }

  async function handleConvertToPo(
    targetPrId: string,
    payload: ConvertRequisitionToPoPayload,
  ) {
    await runMutation(() => convertPurchaseRequisitionToPo(targetPrId, payload), {
      errorFallback: "Failed to convert requisition to Purchase Order.",
      onSuccess: async (res) => {
        setConvertOpen(false);
        const poId = res.data?.purchase_order?.id;
        if (poId) {
          router.push(`/purchasing/orders/${poId}`);
        } else {
          await reload();
        }
      },
    });
  }

  return {
    requisition,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    products,
    suppliers,
    canMutate,
    downloadingPdf,
    handleDownloadPdf,
    editTarget,
    printTarget,
    cancelConfirmOpen,
    setCancelConfirmOpen,
    convertOpen,
    setConvertOpen,
    handleOpenEdit,
    handleOpenConvert,
    handleUpdateDraft,
    handleSubmitForApproval,
    handleConfirmCancel,
    handleConvertToPo,
  };
}
