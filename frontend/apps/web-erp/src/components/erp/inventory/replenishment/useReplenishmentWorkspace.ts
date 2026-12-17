"use client";

import type {
  PaginationMetaDto,
  ReplenishmentItemDto,
  ReplenishmentSummaryDto,
} from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpCsvExport } from "@/components/erp/shared/hooks/useErpCsvExport";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  createDraftPrFromReorder,
  createDraftTransferFromReorder,
  downloadReplenishmentCsv,
  fetchInventoryReplenishment,
} from "@/lib/workspace/workspaceClient";
import {
  EMPTY_REPLENISHMENT_META,
  INITIAL_REPLENISHMENT_SUMMARY,
  itemRowKey,
  type ReplenishmentTabKey,
} from "./replenishmentUtils";

export { REPLENISHMENT_TABS, itemRowKey, type ReplenishmentTabKey } from "./replenishmentUtils";

export function useReplenishmentWorkspace() {
  const router = useRouter();
  const { context, branchParam, feedback, submitting, executeMutation } =
    useErpWorkspaceBootstrap();

  const [statusFilter, setStatusFilter] = useState<ReplenishmentTabKey>("ACTIONABLE");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ReplenishmentItemDto[]>([]);
  const [summary, setSummary] = useState<ReplenishmentSummaryDto>(INITIAL_REPLENISHMENT_SUMMARY);
  const [meta, setMeta] = useState<PaginationMetaDto>(EMPTY_REPLENISHMENT_META);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});
  const [actionModalMode, setActionModalMode] = useState<"PR" | "TRANSFER" | null>(null);

  const pagination = useErpPagination({ defaultPerPage: 25 });
  const { resetPage } = pagination;
  const canCreatePr =
    canOperationalMutate(context, "purchasing.create_po") ||
    canOperationalMutate(context, "inventory.manage_products") ||
    canOperationalMutate(context, "inventory.stock_opname");
  const canCreateTransfer = canOperationalMutate(context, "inventory.branch_transfer");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchInventoryReplenishment({
        branch_id: branchParam,
        status: statusFilter,
        q: search.trim() || undefined,
        page: pagination.page,
        per_page: pagination.perPage,
      });
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setItems(res.data.data);
        setSummary(res.data.summary);
        setMeta(res.data.meta);
      } else {
        feedback.handleApiError(res.data, "Failed to load replenishment suggestions.");
      }
    },
    [branchParam, statusFilter, search, pagination.page, pagination.perPage, feedback],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  const exportCsv = useCallback(
    () => downloadReplenishmentCsv({ branch_id: branchParam, status: statusFilter, q: search.trim() || undefined }),
    [branchParam, statusFilter, search],
  );

  const { exportingCsv, handleExportCsv } = useErpCsvExport({
    exporter: exportCsv,
    onError: feedback.setErrorMessage,
    fallbackError: "Failed to export Replenishment CSV.",
  });

  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeys[itemRowKey(item)]),
    [items, selectedKeys],
  );

  const toggleSelect = useCallback((item: ReplenishmentItemDto) => {
    const key = itemRowKey(item);
    setSelectedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const setOrderQty = useCallback((item: ReplenishmentItemDto, value: string) => {
    setQtyOverrides((prev) => ({ ...prev, [itemRowKey(item)]: value }));
  }, []);

  const getOrderQty = useCallback(
    (item: ReplenishmentItemDto): number => {
      const raw = qtyOverrides[itemRowKey(item)];
      if (raw !== undefined) {
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
      return item.suggested_order_qty > 0 ? item.suggested_order_qty : 1;
    },
    [qtyOverrides],
  );

  const handleGeneratePr = useCallback(
    async (priority: "LOW" | "NORMAL" | "HIGH" | "URGENT", notes: string): Promise<boolean> => {
      if (selectedItems.length === 0) return false;
      const targetBranchId = selectedItems[0].branch_id;
      const res = await executeMutation(
        () =>
          createDraftPrFromReorder({
            branch_id: targetBranchId,
            priority,
            notes: notes.trim() || undefined,
            items: selectedItems
              .filter((i) => i.branch_id === targetBranchId)
              .map((i) => ({ product_id: i.product_id, qty: getOrderQty(i), preferred_supplier_id: i.preferred_supplier_id })),
          }),
        { successNotice: "Draft Purchase Requisition created from Reorder Workbench.", errorFallback: "Failed to create Draft PR." },
      );
      if (res?.ok && res.data) {
        setActionModalMode(null);
        setSelectedKeys({});
        router.push(`/purchasing/requisitions/${res.data.data.id}`);
        return true;
      }
      return false;
    },
    [executeMutation, getOrderQty, router, selectedItems],
  );

  const handleGenerateTransfer = useCallback(
    async (sourceBranchId: string, notes: string): Promise<boolean> => {
      if (selectedItems.length === 0) return false;
      const targetBranchId = selectedItems[0].branch_id;
      const res = await executeMutation(
        () =>
          createDraftTransferFromReorder({
            branch_id: targetBranchId,
            source_branch_id: sourceBranchId,
            notes: notes.trim() || undefined,
            items: selectedItems.filter((i) => i.branch_id === targetBranchId).map((i) => ({ product_id: i.product_id, qty: getOrderQty(i) })),
          }),
        { successNotice: "Draft Branch Transfer created from Reorder Workbench.", errorFallback: "Failed to create Draft Transfer." },
      );
      if (res?.ok && res.data) {
        setActionModalMode(null);
        setSelectedKeys({});
        router.push(`/inventory/transfers/${res.data.data.id}`);
        return true;
      }
      return false;
    },
    [executeMutation, getOrderQty, router, selectedItems],
  );

  const paginationProps: ErpTablePaginationProps = { pagination: meta, onPageChange: pagination.setPage, onPerPageChange: pagination.setPerPage, itemLabel: "items" };

  return {
    feedback,
    loading,
    submitting,
    items,
    summary,
    statusFilter,
    search,
    selectedKeys,
    selectedItems,
    qtyOverrides,
    actionModalMode,
    canCreatePr,
    canCreateTransfer,
    exportingCsv,
    paginationProps,
    setActionModalMode,
    handleStatusChange: (next: ReplenishmentTabKey) => { resetPage(); setStatusFilter(next); },
    handleSearchChange: (value: string) => { resetPage(); setSearch(value); },
    toggleSelect,
    setOrderQty,
    handleExportCsv,
    handleGeneratePr,
    handleGenerateTransfer,
    reload,
  };
}
