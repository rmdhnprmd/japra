"use client";

import type {
  ChannelSkuMappingRecord,
  ProductDto,
  SalesChannelConnectionRecord,
  SalesChannelsOverviewResponse,
} from "@japra/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  createSalesChannelConnection,
  fetchSalesChannelsOverview,
  resolveUnmappedChannelOrder,
  updateSalesChannelConnection,
  upsertChannelSkuMapping,
} from "@/lib/workspace/client/salesChannelsClient";
import { fetchInventoryProducts } from "@/lib/workspace/workspaceClient";
import type { BranchOption, CreateChannelStorePayload } from "./ConnectChannelStoreModal";
import type { UpdateChannelConnectionPayload } from "./EditChannelConnectionModal";
import type { UpsertChannelSkuPayload } from "./UpsertChannelSkuMappingModal";

export function useSalesChannelsWorkspace() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap({
    feedback: { emitToast: false },
  });
  const { clearFeedback, setErrorMessage, setNotice } = feedback;

  const [data, setData] = useState<SalesChannelsOverviewResponse | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const connectOpen = useOverlayTarget<boolean>();
  const editConnectionTarget = useOverlayTarget<SalesChannelConnectionRecord>();
  const mappingTarget = useOverlayTarget<ChannelSkuMappingRecord | null>();

  const canManage = canOperationalMutate(context, "sales_channels.manage");

  const branches = useMemo<BranchOption[]>(() => {
    const units = context?.organization.business_units ?? [];
    return units.flatMap((u) =>
      u.branches.map((b) => ({ id: b.id, code: b.code, name: b.name })),
    );
  }, [context]);

  const loadOverview = useCallback(
    async (isCurrent: () => boolean) => {
      try {
        const overview = await fetchSalesChannelsOverview(branchParam);
        if (!isCurrent()) return;
        setData(overview);
        setErrorMessage(null);
      } catch (err) {
        if (!isCurrent()) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load Sales Channels overview.",
        );
      }
    },
    [branchParam, setErrorMessage],
  );

  const { loading, reload } = useErpAsyncLoad(loadOverview);
  const refreshing = loading && data !== null;

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    fetchInventoryProducts({ branch_id: branchParam || undefined, status: "active", per_page: 200 })
      .then((res) => {
        if (!active || !res.ok || !res.data) return;
        setProducts(res.data.data);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [branchParam, canManage]);

  const handleAdjustBuffer = useCallback(
    async (connectionId: string, nextBuffer: number) => {
      setBusyId(connectionId);
      clearFeedback();
      try {
        await updateSalesChannelConnection(connectionId, {
          buffer_qty: Math.max(0, nextBuffer),
        });
        setNotice("Safety buffer updated.");
        await reload();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to update safety buffer.",
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFeedback, reload, setErrorMessage, setNotice],
  );

  const handleToggleConnectionStatus = useCallback(
    async (conn: SalesChannelConnectionRecord) => {
      const nextStatus = conn.status === "CHANNEL_CONNECTED" ? "DISCONNECTED" : "CHANNEL_CONNECTED";
      setBusyId(conn.id);
      clearFeedback();
      try {
        await updateSalesChannelConnection(conn.id, { status: nextStatus });
        setNotice(
          nextStatus === "DISCONNECTED"
            ? `Store ${conn.shop_name || conn.external_shop_id} disconnected.`
            : `Store ${conn.shop_name || conn.external_shop_id} reconnected.`,
        );
        await reload();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to update store connection status.",
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFeedback, reload, setErrorMessage, setNotice],
  );

  const handleResolveOrder = useCallback(
    async (orderId: string) => {
      setBusyId(orderId);
      clearFeedback();
      try {
        const res = await resolveUnmappedChannelOrder(orderId);
        setNotice(`Order transitioned to ${res.status}.`);
        await reload();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Unable to resolve unmapped order.",
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFeedback, reload, setErrorMessage, setNotice],
  );

  const handleCreateConnection = useCallback(
    async (payload: CreateChannelStorePayload): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      try {
        await createSalesChannelConnection(payload);
        connectOpen.close();
        setNotice(`Connected ${payload.provider} store (${payload.external_shop_id}).`);
        await reload();
        return true;
      } catch (err) {
        setModalError(err instanceof Error ? err.message : "Failed to connect marketplace store.");
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [connectOpen, reload, setNotice],
  );

  const handleUpdateConnection = useCallback(
    async (connectionId: string, payload: UpdateChannelConnectionPayload): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      try {
        await updateSalesChannelConnection(connectionId, payload);
        editConnectionTarget.close();
        setNotice("Marketplace store connection updated.");
        await reload();
        return true;
      } catch (err) {
        setModalError(err instanceof Error ? err.message : "Failed to update store connection.");
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [editConnectionTarget, reload, setNotice],
  );

  const handleUpsertMapping = useCallback(
    async (payload: UpsertChannelSkuPayload): Promise<boolean> => {
      setSubmitting(true);
      setModalError(null);
      try {
        await upsertChannelSkuMapping(payload);
        mappingTarget.close();
        setNotice(`SKU mapping saved for ${payload.external_sku_id}.`);
        await reload();
        return true;
      } catch (err) {
        setModalError(err instanceof Error ? err.message : "Failed to save SKU mapping.");
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [mappingTarget, reload, setNotice],
  );

  return {
    data,
    products,
    branches,
    branchParam,
    canManage,
    loading,
    refreshing,
    submitting,
    busyId,
    modalError,
    setModalError,
    feedback,
    connectOpen,
    editConnectionTarget,
    mappingTarget,
    reload,
    handleAdjustBuffer,
    handleToggleConnectionStatus,
    handleResolveOrder,
    handleCreateConnection,
    handleUpdateConnection,
    handleUpsertMapping,
  };
}
