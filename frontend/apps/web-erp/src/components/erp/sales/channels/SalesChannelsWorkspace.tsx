"use client";

import { Plus } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ConnectChannelStoreModal } from "./ConnectChannelStoreModal";
import { EditChannelConnectionModal } from "./EditChannelConnectionModal";
import { SalesChannelsConnectionsTable } from "./SalesChannelsConnectionsTable";
import { SalesChannelsKpiGrid } from "./SalesChannelsKpiGrid";
import { SalesChannelsOrdersTable } from "./SalesChannelsOrdersTable";
import { SalesChannelsSkuMappingsTable } from "./SalesChannelsSkuMappingsTable";
import { UpsertChannelSkuMappingModal } from "./UpsertChannelSkuMappingModal";
import { useSalesChannelsWorkspace } from "./useSalesChannelsWorkspace";

export function SalesChannelsWorkspace() {
  const ws = useSalesChannelsWorkspace();
  const { data, loading, refreshing, busyId, feedback } = ws;

  return (
    <div className="space-y-5 pb-20 lg:pb-0">
      <ErpPageHeader
        title="Sales Channels & Omnichannel Sync"
        description="Shopee, Tokopedia, and TikTok Shop connections, safety stock buffer, SKU mapping, and settlement queue."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ErpRefreshButton
              refreshing={refreshing}
              disabled={loading || refreshing}
              onClick={() => void ws.reload()}
            />
            {ws.canManage ? (
              <ErpButton
                type="button"
                variant="primary"
                size="sm"
                rounded="xl"
                className="min-h-9 gap-1.5"
                disabled={loading}
                onClick={() => {
                  ws.setModalError(null);
                  ws.connectOpen.openWith(true);
                }}
              >
                <Plus className="size-3.5" aria-hidden />
                <span>Connect Store</span>
              </ErpButton>
            ) : null}
          </div>
        }
      />

      <ErpPageSheet sheetClassName="space-y-6">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          notice={feedback.notice}
        />

        {loading && !data ? (
          <ErpStatusBox message="Loading sales channels..." />
        ) : data ? (
          <>
            <SalesChannelsKpiGrid summary={data.summary} />

            <SalesChannelsConnectionsTable
              connections={data.connections}
              canManage={ws.canManage}
              busyId={busyId}
              onAdjustBuffer={(connectionId, nextBuffer) => {
                void ws.handleAdjustBuffer(connectionId, nextBuffer);
              }}
              onEditConnection={(conn) => {
                ws.setModalError(null);
                ws.editConnectionTarget.openWith(conn);
              }}
              onToggleStatus={(conn) => {
                void ws.handleToggleConnectionStatus(conn);
              }}
            />

            <SalesChannelsSkuMappingsTable
              mappings={data.sku_mappings}
              canManage={ws.canManage}
              hasConnections={data.connections.length > 0}
              onAddMapping={() => {
                ws.setModalError(null);
                ws.mappingTarget.openWith(null);
              }}
              onEditMapping={(mapping) => {
                ws.setModalError(null);
                ws.mappingTarget.openWith(mapping);
              }}
            />

            <SalesChannelsOrdersTable
              orders={data.orders}
              busyId={busyId}
              onResolveOrder={(orderId) => {
                void ws.handleResolveOrder(orderId);
              }}
            />
          </>
        ) : null}
      </ErpPageSheet>

      <ConnectChannelStoreModal
        open={ws.connectOpen.open}
        branches={ws.branches}
        defaultBranchId={ws.branchParam}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.connectOpen.close();
        }}
        onExited={ws.connectOpen.clear}
        onSave={ws.handleCreateConnection}
      />

      <EditChannelConnectionModal
        open={ws.editConnectionTarget.open}
        connection={ws.editConnectionTarget.target}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.editConnectionTarget.close();
        }}
        onExited={ws.editConnectionTarget.clear}
        onSave={ws.handleUpdateConnection}
      />

      <UpsertChannelSkuMappingModal
        open={ws.mappingTarget.open}
        initialMapping={ws.mappingTarget.target}
        connections={data?.connections ?? []}
        products={ws.products}
        submitting={ws.submitting}
        errorMessage={ws.modalError}
        onClose={() => {
          ws.setModalError(null);
          ws.mappingTarget.close();
        }}
        onExited={ws.mappingTarget.clear}
        onSave={ws.handleUpsertMapping}
      />
    </div>
  );
}
