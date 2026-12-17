"use client";

import type { ProjectSummaryDto, PurchaseOrderDto, SupplierDto } from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { type AnalyticDimensionSelection } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { fetchProjects } from "@/lib/workspace/client/projectsClient";
import {
  computeEffectiveWithheldAmount,
  createInitialWithholdingState,
  type PurchasingWithholdingFormState,
} from "@/components/erp/purchasing/shared/PurchasingWithholdingSection";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { resolveScopeMeta } from "@/lib/workspace/nav/scopeMeta";
import {
  createSupplierBill,
  submitSupplierBill,
  uploadSupplierBillAttachment,
} from "@/lib/workspace/workspaceClient";
import {
  countValidBillLines,
  defaultSupplierBillDueDate,
  isUntouchedSingleBillLine,
  resolveSupplierBillPrefill,
  validateAndBuildSupplierBillPayload,
} from "./createSupplierBillFormUtils";
import {
  buildDraftBillLinesFromPo,
  calculateDraftBillTotals,
  createEmptyBillLine,
  type DraftBillLineState,
} from "./supplierBillLineUtils";
import { useErpDraftLines } from "@/components/erp/shared/hooks/useErpDraftLines";
import { useErpDraftSubmit } from "@/components/erp/shared/hooks/useErpDraftSubmit";
import { useSupplierBillMasterData } from "./useSupplierBillMasterData";

export function useCreateSupplierBillForm() {
  const searchParams = useSearchParams();
  const prefillPoId = searchParams.get("po_id")?.trim() || "";
  const prefillSupplierId = searchParams.get("supplier_id")?.trim() || "";
  const prefillAppliedRef = useRef(false);

  const feedback = useErpFeedback();
  const branchScope = useModuleBranchScope("purchasing");
  const { effectiveBranchId } = branchScope;
  const workspaceTimezone = branchScope.context
    ? resolveScopeMeta(branchScope.context, effectiveBranchId || branchScope.selectedScope).timezone
    : "Asia/Jakarta";
  const { submittingMode, setSubmitMode, executeDraftOrSubmit } = useErpDraftSubmit(feedback);

  const [supplierId, setSupplierId] = useState("");
  const [poId, setPoId] = useState("");
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState("");
  const [taxInvoiceNo, setTaxInvoiceNo] = useState("");
  const [isVatCreditable, setIsVatCreditable] = useState(true);
  const [currencyCode, setCurrencyCode] = useState("IDR");
  const [exchangeRate, setExchangeRate] = useState("1");
  const [dimensions, setDimensions] = useState<AnalyticDimensionSelection>({
    costCenterId: "",
    departmentId: "",
    projectId: "",
  });
  const [pph, setPph] = useState<PurchasingWithholdingFormState>(createInitialWithholdingState);
  const [dueDate, setDueDate] = useState(() =>
    defaultSupplierBillDueDate(30, workspaceTimezone),
  );
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);

  useEffect(() => {
    let active = true;
    void fetchProjects({ branch_id: effectiveBranchId || undefined }).then((res) => {
      if (active && res.ok && res.data) {
        setProjects(res.data.projects);
      }
    });
    return () => {
      active = false;
    };
  }, [effectiveBranchId]);
  const { lines, allocateKey, addLine, updateLine, removeLine, replaceLines } =
    useErpDraftLines<DraftBillLineState>({
      createLine: createEmptyBillLine,
      keyPrefix: "bill-line",
    });

  const handleMasterLoaded = useCallback(
    (loadedSuppliers: SupplierDto[], loadedLinkableOrders: PurchaseOrderDto[]) => {
      if (prefillAppliedRef.current) return;
      prefillAppliedRef.current = true;
      const prefill = resolveSupplierBillPrefill({
        prefillPoId,
        prefillSupplierId,
        suppliers: loadedSuppliers,
        linkableOrders: loadedLinkableOrders,
        timezone: workspaceTimezone,
        allocateKey,
      });
      if (!prefill) return;
      if (prefill.poId) setPoId(prefill.poId);
      if (prefill.supplierId) setSupplierId(prefill.supplierId);
      if (prefill.dueDate) setDueDate(prefill.dueDate);
      if (prefill.lines) replaceLines(prefill.lines);
    },
    [allocateKey, prefillPoId, prefillSupplierId, replaceLines, workspaceTimezone],
  );

  const { suppliers, linkableOrders, loadingMaster } = useSupplierBillMasterData(
    effectiveBranchId,
    feedback.handleApiError,
    handleMasterLoaded,
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const selectedPo = useMemo(
    () => linkableOrders.find((po) => po.id === poId) ?? null,
    [linkableOrders, poId],
  );

  function handleSupplierChange(nextSupplierId: string) {
    setSupplierId(nextSupplierId);
    if (!dueDateTouched) {
      const sup = suppliers.find((s) => s.id === nextSupplierId);
      if (sup) setDueDate(defaultSupplierBillDueDate(sup.payment_terms_days, workspaceTimezone));
    }
  }

  function applyPoLines(po: PurchaseOrderDto) {
    if (po.lines.length > 0) replaceLines(buildDraftBillLinesFromPo(po, allocateKey));
  }

  function handlePoChange(nextPoId: string) {
    setPoId(nextPoId);
    const po = linkableOrders.find((item) => item.id === nextPoId);
    if (!po) return;
    if (po.supplier_id) handleSupplierChange(po.supplier_id);
    if (po.currency_code) {
      setCurrencyCode(po.currency_code);
      setExchangeRate(String(po.exchange_rate ?? 1));
    }
    if (isUntouchedSingleBillLine(lines) && po.lines.length > 0) applyPoLines(po);
  }

  function handleDueDateChange(nextDate: string) {
    setDueDateTouched(true);
    setDueDate(nextDate);
  }

  const totals = useMemo(() => calculateDraftBillTotals(lines), [lines]);
  const validLineCount = useMemo(() => countValidBillLines(lines), [lines]);
  const pphWithheldAmount = useMemo(
    () => computeEffectiveWithheldAmount(pph, totals.subtotal),
    [pph, totals.subtotal],
  );
  const netPayableAmount = Math.max(0, Math.round((totals.total - pphWithheldAmount) * 100) / 100);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validation = validateAndBuildSupplierBillPayload({
      effectiveBranchId,
      supplierId,
      poId,
      vendorInvoiceNo,
      taxInvoiceNo,
      isVatCreditable,
      currencyCode,
      exchangeRate,
      costCenterId: dimensions.costCenterId,
      departmentId: dimensions.departmentId,
      projectId: dimensions.projectId,
      pph,
      dueDate,
      notes,
      lines,
    });
    if (!validation.ok) {
      feedback.setErrorMessage(validation.error);
      return;
    }

    await executeDraftOrSubmit({
      listHref: "/purchasing/bills",
      createFallbackError: "Failed to create draft supplier bill.",
      createDocument: async () => {
        const res = await createSupplierBill(validation.payload);
        if (res.ok && res.data?.data && attachmentFile) {
          await uploadSupplierBillAttachment(res.data.data.id, attachmentFile);
        }
        return res;
      },
      submitDocument: (createdBill) => submitSupplierBill(createdBill.id),
      getDocumentNumber: (createdBill) => createdBill.bill_number,
    });
  }

  return {
    feedback,
    branchScope,
    suppliers,
    linkableOrders,
    loadingMaster,
    submittingMode,
    supplierId,
    selectedSupplier,
    poId,
    selectedPo,
    vendorInvoiceNo,
    setVendorInvoiceNo,
    taxInvoiceNo,
    setTaxInvoiceNo,
    isVatCreditable,
    setIsVatCreditable,
    currencyCode,
    setCurrencyCode,
    exchangeRate,
    setExchangeRate,
    dimensions,
    setDimensions,
    pph,
    setPph,
    pphWithheldAmount,
    netPayableAmount,
    dueDate,
    notes,
    setNotes,
    attachmentFile,
    setAttachmentFile,
    projects,
    lines,
    totals,
    validLineCount,
    handleSupplierChange,
    handlePoChange,
    applyPoLines,
    handleDueDateChange,
    addLine,
    updateLine,
    removeLine,
    setSubmitMode,
    handleSubmit,
  };
}
