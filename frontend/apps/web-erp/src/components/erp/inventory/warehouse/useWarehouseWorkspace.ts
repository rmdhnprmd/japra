"use client";

import type {
  ExpiryAlertRecord,
  InventoryBatchRecord,
  ProductDto,
  WarehouseBinRecord,
  WarehouseOverviewDto,
} from "@japra/api-contract";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { useErpPagination } from "@/components/erp/shared/hooks/useErpPagination";
import { type ErpRedirectBanner } from "@/components/erp/shared/hooks/useErpRedirectBanner";
import { useErpSort } from "@/components/erp/shared/hooks/useErpSort";
import { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import type { ErpButtonTabItem } from "@/components/erp/shared/navigation/ErpTabBar";
import type { ErpTablePaginationProps } from "@/components/erp/shared/ui/ErpTablePagination";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import { fetchInventoryProducts } from "@/lib/workspace/client/inventoryCatalogClient";
import {
  fetchExpiryAlerts,
  fetchInventoryBatches,
  fetchWarehouseBins,
  fetchWarehouseOverview,
  transferBatchBin,
  updateBatchStatus,
  updateWarehouseBin,
} from "@/lib/workspace/client/warehouseAdvancedClient";
import {
  BATCH_SORT_DEFAULT_DIRS,
  BIN_SORT_DEFAULT_DIRS,
  EXPIRY_SORT_DEFAULT_DIRS,
  matchesBatchSearch,
  matchesBinSearch,
  matchesExpirySearch,
  paginateSlice,
  parseWarehouseTab,
  sortBatches,
  sortBins,
  sortExpiryAlerts,
  type BatchSortKey,
  type BinSortKey,
  type ExpirySortKey,
  type WarehouseTab,
} from "./warehouseUtils";

const REDIRECT_KEYS = ["created", "kind"] as const;

function buildWarehouseRedirectBanner(searchParams: URLSearchParams): ErpRedirectBanner | null {
  const created = searchParams.get("created");
  if (!created) return null;
  const kind = searchParams.get("kind");
  return {
    kind: "notice",
    text:
      kind === "bin"
        ? `Warehouse bin ${created} created.`
        : `Batch ${created} received into warehouse stock.`,
  };
}

function resolveCleanWarehouseHref(searchParams: URLSearchParams): string {
  const tab = parseWarehouseTab(searchParams.get("tab"));
  return tab === "batches" ? "/inventory/warehouse" : `/inventory/warehouse?tab=${tab}`;
}

export function useWarehouseWorkspace() {
  const searchParams = useSearchParams();
  const {
    context,
    branchParam,
    feedback,
    redirectBanner,
    clearRedirectBanner,
  } = useErpWorkspaceWithRedirect({
    redirect: {
      buildBanner: buildWarehouseRedirectBanner,
      keysToStrip: REDIRECT_KEYS,
      resolveCleanHref: resolveCleanWarehouseHref,
    },
  });
  const { setErrorMessage, setNotice, clearFeedback } = feedback;

  const [tab, setTab] = useState<WarehouseTab>(() => parseWarehouseTab(searchParams.get("tab")));
  const [search, setSearch] = useState("");
  const [overview, setOverview] = useState<WarehouseOverviewDto | null>(null);
  const [bins, setBins] = useState<WarehouseBinRecord[]>([]);
  const [batches, setBatches] = useState<InventoryBatchRecord[]>([]);
  const [alerts, setAlerts] = useState<ExpiryAlertRecord[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const [allocationDrawerOpen, setAllocationDrawerOpen] = useState(false);
  const [allocationPresetProductId, setAllocationPresetProductId] = useState<string>("");

  const pagination = useErpPagination({ defaultPerPage: 10 });
  const { resetPage } = pagination;

  const batchSort = useErpSort<BatchSortKey>({
    defaultKey: "batch_number",
    defaultDir: "asc",
    defaultDirs: BATCH_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const binSort = useErpSort<BinSortKey>({
    defaultKey: "bin_code",
    defaultDir: "asc",
    defaultDirs: BIN_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const expirySort = useErpSort<ExpirySortKey>({
    defaultKey: "days_remaining",
    defaultDir: "asc",
    defaultDirs: EXPIRY_SORT_DEFAULT_DIRS,
    onChange: resetPage,
  });

  const canMutate = canOperationalMutate(
    context,
    "inventory.manage_products",
    "inventory.receive_stock",
    "inventory.stock_opname",
  );

  const branches = useMemo(
    () =>
      context?.organization.business_units.flatMap((u) =>
        u.branches
          .filter((b) => b.status === "ACTIVE")
          .map((b) => ({ id: b.id, name: b.name })),
      ) ?? [],
    [context],
  );
  const defaultBranchId = branchParam ?? context?.user.branch_id ?? branches[0]?.id ?? "";

  const loadAll = useCallback(
    async (isCurrent: () => boolean) => {
      setErrorMessage(null);
      try {
        const [ovRes, binRes, batchRes, alertRes, prodRes] = await Promise.all([
          fetchWarehouseOverview(branchParam),
          fetchWarehouseBins(branchParam),
          fetchInventoryBatches({ branch_id: branchParam }),
          fetchExpiryAlerts(branchParam, 90),
          fetchInventoryProducts({ branch_id: branchParam }),
        ]);
        if (!isCurrent()) return;
        setOverview(ovRes.overview);
        setBins(binRes.bins);
        setBatches(batchRes.batches);
        setAlerts(alertRes.alerts);
        setProducts(prodRes.ok ? prodRes.data.data : []);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load Warehouse Advanced workspace.",
        );
      }
    },
    [branchParam, setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadAll);
  const { submitting, runAction } = useErpAsyncAction(setErrorMessage);

  const refreshWithNotice = useCallback(
    async (message: string) => {
      clearFeedback();
      await reload();
      setNotice(message);
    },
    [clearFeedback, reload, setNotice],
  );

  const handleTabChange = useCallback(
    (nextTab: WarehouseTab) => {
      setTab(nextTab);
      resetPage();
    },
    [resetPage],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      clearRedirectBanner();
      setSearch(value);
      resetPage();
    },
    [clearRedirectBanner, resetPage],
  );

  const handleTransferBin = useCallback(
    async (batch: InventoryBatchRecord, toBinId: string) => {
      if (!toBinId || toBinId === batch.bin_id) return;
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => transferBatchBin(batch.id, { to_bin_id: toBinId }), {
        errorFallback: "Bin transfer failed.",
        onSuccess: () => refreshWithNotice(`Batch ${batch.batch_number} transferred to new bin.`),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const handleToggleBatchStatus = useCallback(
    async (batch: InventoryBatchRecord) => {
      const nextStatus = batch.status === "QUARANTINE" ? "ACTIVE" : "QUARANTINE";
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => updateBatchStatus(batch.id, { status: nextStatus }), {
        errorFallback: "Status update failed.",
        onSuccess: () => refreshWithNotice(`Batch ${batch.batch_number} marked ${nextStatus}.`),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const handleToggleBinActive = useCallback(
    async (bin: WarehouseBinRecord) => {
      clearRedirectBanner();
      clearFeedback();
      await runAction(() => updateWarehouseBin(bin.id, { is_active: !bin.is_active }), {
        errorFallback: "Failed to update bin.",
        onSuccess: () =>
          refreshWithNotice(
            `Bin ${bin.bin_code} ${bin.is_active ? "deactivated" : "activated"}.`,
          ),
      });
    },
    [clearFeedback, clearRedirectBanner, refreshWithNotice, runAction],
  );

  const openAllocationDrawer = useCallback((presetProductId = "") => {
    setAllocationPresetProductId(presetProductId);
    setAllocationDrawerOpen(true);
  }, []);

  const closeAllocationDrawer = useCallback(() => {
    setAllocationDrawerOpen(false);
  }, []);

  const filteredBatches = useMemo(
    () =>
      sortBatches(
        batches.filter((b) => matchesBatchSearch(b, search)),
        batchSort.sortKey,
        batchSort.sortDir,
      ),
    [batchSort.sortDir, batchSort.sortKey, batches, search],
  );

  const filteredBins = useMemo(
    () =>
      sortBins(
        bins.filter((b) => matchesBinSearch(b, search)),
        binSort.sortKey,
        binSort.sortDir,
      ),
    [binSort.sortDir, binSort.sortKey, bins, search],
  );

  const filteredAlerts = useMemo(
    () =>
      sortExpiryAlerts(
        alerts.filter((a) => matchesExpirySearch(a, search)),
        expirySort.sortKey,
        expirySort.sortDir,
      ),
    [alerts, expirySort.sortDir, expirySort.sortKey, search],
  );

  const batchSlice = useMemo(
    () => paginateSlice(filteredBatches, pagination.page, pagination.perPage),
    [filteredBatches, pagination.page, pagination.perPage],
  );

  const binSlice = useMemo(
    () => paginateSlice(filteredBins, pagination.page, pagination.perPage),
    [filteredBins, pagination.page, pagination.perPage],
  );

  const alertSlice = useMemo(
    () => paginateSlice(filteredAlerts, pagination.page, pagination.perPage),
    [filteredAlerts, pagination.page, pagination.perPage],
  );

  const activeMeta =
    tab === "batches"
      ? batchSlice.meta
      : tab === "bins"
        ? binSlice.meta
        : alertSlice.meta;

  const activeItemLabel =
    tab === "batches" ? "batches" : tab === "bins" ? "bins" : "alerts";

  const paginationProps = useMemo<ErpTablePaginationProps | undefined>(() => {
    if (!activeMeta) return undefined;
    return {
      pagination: activeMeta,
      onPageChange: pagination.setPage,
      onPerPageChange: pagination.setPerPage,
      perPageOptions: [10, 20, 50],
      itemLabel: activeItemLabel,
      disabled: loading || submitting,
    };
  }, [activeItemLabel, activeMeta, loading, pagination.setPage, pagination.setPerPage, submitting]);

  const tabItems: ReadonlyArray<ErpButtonTabItem<WarehouseTab>> = useMemo(
    () => [
      { key: "batches", label: "Batches & Lots", count: batches.length },
      { key: "bins", label: "Bins & Racks", count: bins.length },
      { key: "expiry", label: "Expiry Alerts", count: alerts.length },
    ],
    [alerts.length, batches.length, bins.length],
  );

  return {
    tab,
    tabItems,
    handleTabChange,
    search,
    handleSearchChange,
    isFiltered: Boolean(search.trim()),
    overview,
    bins,
    products,
    branches,
    defaultBranchId,
    canMutate,
    feedback,
    redirectBanner,
    clearRedirectBanner,
    loading,
    submitting,
    batchSort,
    binSort,
    expirySort,
    pagedBatches: batchSlice.paged,
    pagedBins: binSlice.paged,
    pagedAlerts: alertSlice.paged,
    paginationProps,
    handleTransferBin,
    handleToggleBatchStatus,
    handleToggleBinActive,
    refreshWithNotice,
    setErrorMessage,
    allocationDrawerOpen,
    allocationPresetProductId,
    openAllocationDrawer,
    closeAllocationDrawer,
  };
}
