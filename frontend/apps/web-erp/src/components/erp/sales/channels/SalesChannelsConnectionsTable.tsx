"use client";

import type { SalesChannelConnectionRecord } from "@japra/api-contract";
import { Pencil, Plug, Unplug } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import {
  CHANNEL_CONNECTION_STATUS_META,
  CHANNEL_PROVIDER_LABEL,
} from "./salesChannelsHelpers";

interface SalesChannelsConnectionsTableProps {
  connections: SalesChannelConnectionRecord[];
  canManage: boolean;
  busyId: string | null;
  onAdjustBuffer: (connectionId: string, nextBuffer: number) => void;
  onEditConnection: (conn: SalesChannelConnectionRecord) => void;
  onToggleStatus: (conn: SalesChannelConnectionRecord) => void;
}

export function SalesChannelsConnectionsTable({
  connections,
  canManage,
  busyId,
  onAdjustBuffer,
  onEditConnection,
  onToggleStatus,
}: SalesChannelsConnectionsTableProps) {
  return (
    <section aria-labelledby="sales-channels-connections-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="sales-channels-connections-heading"
          className="text-sm font-semibold text-ink"
        >
          Connected Marketplace Stores
        </h2>
        <span className="font-mono text-[11px] text-muted tabular-nums">
          {connections.length} {connections.length === 1 ? "store" : "stores"}
        </span>
      </div>

      <ErpTableShell
        minWidthClassName="min-w-[700px]"
        pagination={null}
        head={
          <tr>
            <th className="px-4 py-2.5">Provider</th>
            <th className="px-4 py-2.5">Store / Shop ID</th>
            <th className="px-4 py-2.5">Branch</th>
            <th className="px-4 py-2.5">Safety Buffer</th>
            <th className="px-4 py-2.5">Status</th>
            {canManage ? <th className="px-4 py-2.5 text-right">Actions</th> : null}
          </tr>
        }
      >
        {connections.length === 0 ? (
          <ErpTableEmptyRow
            colSpan={canManage ? 6 : 5}
            message="No marketplace store connected yet."
          />
        ) : (
          connections.map((conn) => {
            const statusMeta = CHANNEL_CONNECTION_STATUS_META[conn.status] ?? {
              label: conn.status,
              tone: "neutral" as const,
            };
            const isBusy = busyId === conn.id;

            return (
              <tr key={conn.id} className="hover:bg-surface-2/50">
                <td className="px-4 py-3 font-medium text-ink">
                  {CHANNEL_PROVIDER_LABEL[conn.provider] ?? conn.provider}
                </td>
                <td className="px-4 py-3">
                  {conn.shop_name ? (
                    <div className="text-sm font-medium text-ink">{conn.shop_name}</div>
                  ) : null}
                  <div className="font-mono text-xs text-muted">{conn.external_shop_id}</div>
                </td>
                <td className="px-4 py-3 text-ink">
                  {conn.branch_name ?? conn.branch_id}
                </td>
                <td className="px-4 py-3">
                  <div className="inline-flex items-center gap-2">
                    <ErpButton
                      variant="secondary"
                      size="xs"
                      disabled={!canManage || isBusy || conn.buffer_qty <= 0}
                      aria-label={`Decrease safety buffer for ${conn.external_shop_id}`}
                      onClick={() => onAdjustBuffer(conn.id, conn.buffer_qty - 1)}
                    >
                      −
                    </ErpButton>
                    <span className="min-w-[2rem] text-center font-mono text-xs font-medium text-ink tabular-nums">
                      {conn.buffer_qty}
                    </span>
                    <ErpButton
                      variant="secondary"
                      size="xs"
                      disabled={!canManage || isBusy}
                      aria-label={`Increase safety buffer for ${conn.external_shop_id}`}
                      onClick={() => onAdjustBuffer(conn.id, conn.buffer_qty + 1)}
                    >
                      +
                    </ErpButton>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={statusMeta.tone}>{statusMeta.label}</ErpStatusBadge>
                </td>
                {canManage ? (
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <ErpButton
                        variant="secondary"
                        size="xs"
                        disabled={isBusy}
                        className="gap-1"
                        onClick={() => onEditConnection(conn)}
                      >
                        <Pencil className="size-3" aria-hidden />
                        <span>Edit</span>
                      </ErpButton>
                      <ErpButton
                        variant={conn.status === "CHANNEL_CONNECTED" ? "ghost" : "secondary"}
                        size="xs"
                        disabled={isBusy}
                        className="gap-1"
                        onClick={() => onToggleStatus(conn)}
                      >
                        {conn.status === "CHANNEL_CONNECTED" ? (
                          <>
                            <Unplug className="size-3" aria-hidden />
                            <span>Disconnect</span>
                          </>
                        ) : (
                          <>
                            <Plug className="size-3" aria-hidden />
                            <span>Reconnect</span>
                          </>
                        )}
                      </ErpButton>
                    </div>
                  </td>
                ) : null}
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </section>
  );
}
