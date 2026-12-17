"use client";

import type {
  PurchaseOrderDto,
  SupplierBillDetailDto,
  SupplierDto,
} from "@japra/api-contract";
import { useCallback, useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelSupplierBill,
  capitalizeSupplierBillAssets,
  downloadSupplierBillAttachment,
  downloadSupplierBillPdf,
  fetchPurchaseOrders,
  fetchSupplierBillDetail,
  fetchSuppliers,
  submitSupplierBill,
  updateSupplierBill,
  uploadSupplierBillAttachment,
  type UpdateSupplierBillPayload,
} from "@/lib/workspace/workspaceClient";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import { useSupplierBillCredit } from "./useSupplierBillCredit";

export function useSupplierBillDetail(billId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const mutation = useErpMutation(feedback, { errorTarget: "local" });
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = mutation;

  const [bill, setBill] = useState<SupplierBillDetailDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);

  const editTarget = useOverlayTarget<SupplierBillDetailDto>();
  const cancelTarget = useOverlayTarget<SupplierBillDetailDto>();
  const submitTarget = useOverlayTarget<SupplierBillDetailDto>();
  const printTarget = useOverlayTarget<SupplierBillDetailDto>();
  const [downloadingAttachment, setDownloadingAttachment] = useState(false);

  const canMutate = canOperationalMutate(context, "purchasing.create_po");
  const { downloadingPdf, handleDownloadPdf } = useErpPdfDownload<SupplierBillDetailDto>({
    downloader: (doc, filename) => downloadSupplierBillPdf(doc.id, filename),
    getFilename: (doc) => `${doc.bill_number}.pdf`,
    onError: (msg) => feedback.setErrorMessage(msg),
    fallbackError: "Failed to download Supplier Bill PDF.",
  });

  const loadBill = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchSupplierBillDetail(billId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setBill(res.data.data);
      } else if (res.status === 404) {
        setBill(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Supplier Bill details.");
      }
    },
    [billId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadBill);

  const ensureEditMasterData = useCallback(async () => {
    if (suppliers.length > 0 && orders.length > 0) return;
    const [supRes, poRes] = await Promise.all([fetchSuppliers(), fetchPurchaseOrders()]);
    if (supRes.ok && supRes.data) setSuppliers(supRes.data.data);
    if (poRes.ok && poRes.data) setOrders(poRes.data.data);
  }, [suppliers.length, orders.length]);

  const handleOpenEdit = async (target: SupplierBillDetailDto) => {
    setModalError(null);
    await ensureEditMasterData();
    editTarget.openWith(target);
  };

  async function handleUpdate(
    targetBillId: string,
    payload: UpdateSupplierBillPayload,
  ): Promise<boolean> {
    return runMutation(() => updateSupplierBill(targetBillId, payload), {
      errorFallback: "Failed to update Supplier Bill.",
      onSuccess: async () => {
        editTarget.close();
        feedback.setNotice("Supplier Bill draft updated.");
        await reload();
      },
    });
  }

  async function handleCancel(targetBillId: string): Promise<boolean> {
    return runMutation(() => cancelSupplierBill(targetBillId), {
      errorFallback: "Failed to cancel Supplier Bill.",
      onSuccess: async () => {
        cancelTarget.close();
        feedback.setNotice("Supplier Bill cancelled.");
        await reload();
      },
    });
  }

  async function handleConfirmSubmit() {
    const target = submitTarget.target;
    if (!target) return;
    await runMutation(() => submitSupplierBill(target.id), {
      errorFallback: "Failed to submit Supplier Bill for 3-way match.",
      onSuccess: async () => {
        submitTarget.close();
        feedback.setNotice(`Bill ${target.bill_number} submitted for 3-way verification.`);
        await reload();
      },
    });
  }

  async function handleUploadAttachment(file: File) {
    if (!bill) return;
    await runMutation(() => uploadSupplierBillAttachment(bill.id, file), {
      errorFallback: "Failed to upload supplier bill attachment.",
      errorTarget: "feedback",
      onSuccess: async () => {
        feedback.setNotice(`Attachment uploaded to ${bill.bill_number}.`);
        await reload();
      },
    });
  }

  async function handleDownloadAttachment() {
    if (!bill) return;
    setDownloadingAttachment(true);
    try {
      const res = await downloadSupplierBillAttachment(bill.id, bill.bill_number);
      if (!res.ok) {
        feedback.setErrorMessage(res.error ?? "Failed to download attachment.");
      }
    } finally {
      setDownloadingAttachment(false);
    }
  }

  async function handleCapitalizeAssets() {
    if (!bill) return;
    await runMutation(() => capitalizeSupplierBillAssets(bill.id, {}), {
      errorFallback: "Failed to capitalize CapEx items into Fixed Assets.",
      errorTarget: "feedback",
      onSuccess: async (res) => {
        const count = res.data.created_count;
        feedback.setNotice(
          count > 0
            ? `Capitalized ${count} Fixed Asset draft(s) from ${bill.bill_number} (no duplicate GL posted).`
            : `All CapEx lines on ${bill.bill_number} are already capitalized.`,
        );
        await reload();
      },
    });
  }

  const subtotal = useMemo(
    () => (bill ? bill.lines.reduce((sum, l) => sum + l.qty * l.unit_price, 0) : 0),
    [bill],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(bill?.total_amount ?? 0, subtotal),
    [bill?.total_amount, subtotal],
  );
  const outstanding = bill
    ? (bill.open_amount ?? Math.max(0, bill.total_amount - bill.paid_amount - (bill.debited_amount ?? 0)))
    : 0;
  const credit = useSupplierBillCredit({ context, bill, outstanding, reloadBill: reload, feedback, runMutation });

  return {
    feedback, bill, notFound, loading, reload, suppliers, orders, submitting,
    modalError, setModalError, canMutate, subtotal, taxAmount, outstanding, credit,
    editTarget, cancelTarget, submitTarget, printTarget, downloadingPdf, handleDownloadPdf,
    downloadingAttachment, handleUploadAttachment, handleDownloadAttachment, handleCapitalizeAssets, handleOpenEdit,
    handleUpdate, handleCancel, handleConfirmSubmit,
  };
}
