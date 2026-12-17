"use client";

import type {
  InventoryCostLayerDto,
  InventoryValuationMethod,
  InventoryValuationReportDto,
  InventoryValuationSettingsDto,
  PaginationMetaDto,
  StockAgingReportDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { resolveScopeMeta } from "@/lib/workspace/ddnsNav";
import {
  downloadInventoryValuationCsv,
  downloadStockAgingCsv,
  fetchInventoryCostLayers,
  fetchInventoryValuationReport,
  fetchInventoryValuationSettings,
  fetchStockAgingReport,
  updateInventoryValuationSettings,
} from "@/lib/workspace/workspaceClient";
import type { InventoryValuationPdfPreviewTarget } from "./InventoryValuationPrintModal";

export type InventoryReportTabKey = "VALUATION" | "AGING" | "COST_LAYERS";

const EMPTY_META: PaginationMetaDto = {
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
  from: null,
  to: null,
  has_more: false,
};

export function useInventoryReports() {
  const { context, selectedScope, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<InventoryReportTabKey>("VALUATION");
  const [asOfDate, setAsOfDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [search, setSearch] = useState("");
  const [bucketFilter, setBucketFilter] = useState("ALL");
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewTarget, setPdfPreviewTarget] =
    useState<InventoryValuationPdfPreviewTarget | null>(null);

  const [valuation, setValuation] =
    useState<InventoryValuationReportDto | null>(null);
  const [aging, setAging] = useState<StockAgingReportDto | null>(null);
  const [valuationSettings, setValuationSettings] =
    useState<InventoryValuationSettingsDto | null>(null);
  const [costLayers, setCostLayers] = useState<InventoryCostLayerDto[]>([]);
  const [costLayersMeta, setCostLayersMeta] = useState<PaginationMetaDto>(EMPTY_META);
  const [layerStatusFilter, setLayerStatusFilter] = useState("OPEN");
  const [savingMethod, setSavingMethod] = useState(false);

  const pagination = useErpPagination({ defaultPerPage: 25 });
  const { resetPage } = pagination;

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      if (tab === "VALUATION") {
        const res = await fetchInventoryValuationReport({
          branch_id: branchParam,
          as_of_date: asOfDate,
          q: search.trim() || undefined,
          page: pagination.page,
          per_page: pagination.perPage,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) {
          setValuation(res.data);
        } else {
          handleApiError(res.data, "Failed to load inventory valuation report.");
        }
      } else if (tab === "AGING") {
        const res = await fetchStockAgingReport({
          branch_id: branchParam,
          as_of_date: asOfDate,
          q: search.trim() || undefined,
          bucket: bucketFilter,
          page: pagination.page,
          per_page: pagination.perPage,
        });
        if (!isCurrent()) return;
        if (res.ok && res.data) {
          setAging(res.data);
        } else {
          handleApiError(res.data, "Failed to load stock aging report.");
        }
      } else {
        const [settingsRes, layersRes] = await Promise.all([
          fetchInventoryValuationSettings(),
          fetchInventoryCostLayers({
            branch_id: branchParam,
            status: layerStatusFilter,
            page: pagination.page,
            per_page: pagination.perPage,
          }),
        ]);
        if (!isCurrent()) return;
        if (settingsRes.ok && settingsRes.data) {
          setValuationSettings(settingsRes.data);
        }
        if (layersRes.ok && layersRes.data) {
          setCostLayers(layersRes.data.data ?? []);
          if (layersRes.data.pagination) {
            setCostLayersMeta(layersRes.data.pagination);
          }
        } else {
          handleApiError(layersRes.data, "Failed to load FIFO cost layers.");
        }
      }
    },
    [
      tab,
      branchParam,
      asOfDate,
      search,
      bucketFilter,
      layerStatusFilter,
      pagination.page,
      pagination.perPage,
      handleApiError,
    ],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(() => {
    if (tab === "VALUATION") {
      return downloadInventoryValuationCsv({
        branch_id: branchParam,
        as_of_date: asOfDate,
        q: search.trim() || undefined,
      });
    }
    return downloadStockAgingCsv({
      branch_id: branchParam,
      as_of_date: asOfDate,
      q: search.trim() || undefined,
      bucket: bucketFilter,
    });
  }, [tab, branchParam, asOfDate, search, bucketFilter]);

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Inventory Report CSV.",
  });

  const openPdfPreview = useCallback(() => {
    const scopeLabel = context
      ? resolveScopeMeta(context, selectedScope).scopeShortLabel
      : "All Branches";
    const trimmedSearch = search.trim() || undefined;
    const filename = `inventory-valuation-${asOfDate || "report"}.pdf`;

    setPdfPreviewTarget({
      branchId: branchParam,
      scopeLabel,
      asOfDate,
      q: trimmedSearch,
      filename,
    });
    setPdfPreviewOpen(true);
  }, [asOfDate, branchParam, context, search, selectedScope]);

  const closePdfPreview = useCallback(() => {
    setPdfPreviewOpen(false);
  }, []);

  const clearPdfPreviewTarget = useCallback(() => {
    setPdfPreviewTarget(null);
  }, []);

  const activeMeta =
    tab === "VALUATION"
      ? (valuation?.meta ?? EMPTY_META)
      : tab === "AGING"
        ? (aging?.meta ?? EMPTY_META)
        : costLayersMeta;

  const handleSaveDefaultMethod = useCallback(
    async (method: InventoryValuationMethod) => {
      feedback.clearFeedback();
      setSavingMethod(true);
      const res = await updateInventoryValuationSettings({
        default_valuation_method: method,
      });
      setSavingMethod(false);
      if (res.ok) {
        feedback.setNotice(`Default inventory valuation method updated to ${method}.`);
        await reload();
      } else {
        handleApiError(res.data, "Failed to update default valuation policy.");
      }
    },
    [feedback, handleApiError, reload],
  );

  const paginationProps: ErpTablePaginationProps = {
    pagination: activeMeta,
    onPageChange: pagination.setPage,
    onPerPageChange: pagination.setPerPage,
    itemLabel: tab === "COST_LAYERS" ? "Layers" : "SKUs",
  };

  return {
    feedback,
    loading,
    reload,
    tab,
    asOfDate,
    search,
    bucketFilter,
    valuation,
    aging,
    valuationSettings,
    costLayers,
    layerStatusFilter,
    savingMethod,
    exportingCsv,
    pdfPreviewOpen,
    pdfPreviewTarget,
    paginationProps,
    setTab: (next: InventoryReportTabKey) => {
      resetPage();
      setTab(next);
    },
    setAsOfDate: (next: string) => {
      resetPage();
      setAsOfDate(next);
    },
    setSearch: (next: string) => {
      resetPage();
      setSearch(next);
    },
    setBucketFilter: (next: string) => {
      resetPage();
      setBucketFilter(next);
    },
    setLayerStatusFilter: (next: string) => {
      resetPage();
      setLayerStatusFilter(next);
    },
    handleSaveDefaultMethod,
    handleExportCsv,
    openPdfPreview,
    closePdfPreview,
    clearPdfPreviewTarget,
  };
}
