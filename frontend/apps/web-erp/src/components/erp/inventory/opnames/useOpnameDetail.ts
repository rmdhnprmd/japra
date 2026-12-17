"use client";

import type { ProductDto, StockOpnameDto, StockOpnameLineDto } from "@japra/api-contract";
import { type FormEvent, useCallback, useMemo, useRef, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelStockOpname,
  downloadStockOpnamePdf,
  fetchInventoryProducts,
  fetchStockOpnameDetail,
  recordOpnameLines,
  submitStockOpname,
} from "@/lib/workspace/workspaceClient";
import { useErpPdfDownload } from "@/components/erp/shared/hooks/useErpPdfDownload";
import { summarizeOpname } from "./opnameUtils";

/**
 * View-model hook for the Stock Opname detail workspace.
 * Manages single-session loading, branch-scoped product snapshots, line-count entry, and lifecycle actions.
 */
export function useOpnameDetail(opnameId: string) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [opname, setOpname] = useState<StockOpnameDto | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [notFound, setNotFound] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState("");
  const [countedQty, setCountedQty] = useState("0");
  const [lineNotes, setLineNotes] = useState("");
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const printTarget = useOverlayTarget<StockOpnameDto>();
  const { downloadingPdf, handleDownloadPdf } = useErpPdfDownload<StockOpnameDto>({
    downloader: (doc, filename) => downloadStockOpnamePdf(doc.id, filename),
    getFilename: (doc) => `${doc.opname_number}.pdf`,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to download Stock Opname PDF.",
  });

  const canMutate = canOperationalMutate(context, "inventory.stock_opname");
  const tenantTimezone = context?.tenant?.default_timezone ?? null;

  const loadDetail = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchStockOpnameDetail(opnameId);
      if (!isCurrent()) return;

      if (res.ok && res.data) {
        const detail = res.data.data;
        setOpname(detail);

        if (detail.status === "IN_PROGRESS" && canMutate) {
          const prodRes = await fetchInventoryProducts({ branch_id: detail.branch_id });
          if (!isCurrent()) return;
          if (prodRes.ok && prodRes.data) {
            setProducts(prodRes.data.data);
          }
        } else {
          setProducts([]);
        }
      } else if (res.status === 404) {
        setOpname(null);
        setProducts([]);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load Stock Opname details.");
      }
    },
    [opnameId, canMutate, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadDetail);

  const summary = useMemo(
    () => (opname ? summarizeOpname(opname) : null),
    [opname],
  );

  const canRecord = Boolean(canMutate && opname?.status === "IN_PROGRESS");
  const canSubmit = Boolean(canRecord && opname && opname.lines.length > 0);
  const canCancel = canRecord;

  const countedProductIds = useMemo(
    () => new Set(opname?.lines.map((line) => line.product_id) ?? []),
    [opname],
  );

  const handleSelectProduct = useCallback(
    (productId: string) => {
      setSelectedProductId(productId);
      const existing = opname?.lines.find((line) => line.product_id === productId);
      if (existing) {
        setCountedQty(String(existing.counted_qty));
        setLineNotes(existing.notes ?? "");
      } else {
        setCountedQty("0");
        setLineNotes("");
      }
    },
    [opname],
  );

  const handleRecountLine = useCallback((line: StockOpnameLineDto) => {
    setSelectedProductId(line.product_id);
    setCountedQty(String(line.counted_qty));
    setLineNotes(line.notes ?? "");
    window.requestAnimationFrame(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    });
  }, []);

  const handleSubmitCount = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!opname || !selectedProductId || submitting) return;

      await runMutation(
        () =>
          recordOpnameLines(opname.id, [
            {
              product_id: selectedProductId,
              counted_qty: Math.max(0, Number(countedQty) || 0),
              notes: lineNotes.trim() || undefined,
            },
          ]),
        {
          errorFallback: "Failed to record opname count.",
          successNotice: "Physical count recorded with timestamped snapshot.",
          onSuccess: async () => {
            setSelectedProductId("");
            setCountedQty("0");
            setLineNotes("");
            await reload();
          },
        },
      );
    },
    [countedQty, lineNotes, opname, reload, runMutation, selectedProductId, submitting],
  );

  const handleConfirmSubmit = useCallback(
    async (targetId: string): Promise<boolean> => {
      return runMutation(() => submitStockOpname(targetId), {
        errorFallback: "Failed to submit opname.",
        successNotice: "Stock Opname submitted to Approval Inbox.",
        onSuccess: async () => {
          setSubmitModalOpen(false);
          await reload();
        },
      });
    },
    [reload, runMutation],
  );

  const handleConfirmCancel = useCallback(
    async (targetId: string): Promise<boolean> => {
      return runMutation(() => cancelStockOpname(targetId), {
        errorFallback: "Failed to cancel stock opname.",
        successNotice: "Stock Opname session cancelled.",
        onSuccess: async () => {
          setCancelModalOpen(false);
          await reload();
        },
      });
    },
    [reload, runMutation],
  );

  return {
    opname,
    summary,
    products,
    tenantTimezone,
    loading,
    notFound,
    reload,
    feedback,
    submitting,
    printTarget,
    downloadingPdf,
    handleDownloadPdf,
    canRecord,
    canSubmit,
    canCancel,
    countedProductIds,
    selectedProductId,
    countedQty,
    setCountedQty,
    lineNotes,
    setLineNotes,
    qtyInputRef,
    handleSelectProduct,
    handleRecountLine,
    handleSubmitCount,
    submitModalOpen,
    setSubmitModalOpen,
    cancelModalOpen,
    setCancelModalOpen,
    handleConfirmSubmit,
    handleConfirmCancel,
  };
}
