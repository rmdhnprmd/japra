"use client";

import type {
  SalesChannelConnectionRecord,
  SalesChannelConnectionStatus,
} from "@japra/api-contract";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpSheetModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { CHANNEL_PROVIDER_LABEL } from "./salesChannelsHelpers";

export interface UpdateChannelConnectionPayload {
  shop_name?: string;
  buffer_qty?: number;
  status?: SalesChannelConnectionStatus;
  access_token?: string;
  refresh_token?: string;
}

interface EditChannelConnectionModalProps {
  open: boolean;
  connection: SalesChannelConnectionRecord | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (connectionId: string, payload: UpdateChannelConnectionPayload) => Promise<boolean>;
}

/**
 * Modal for editing a marketplace connection's store name, status, safety stock buffer, or API tokens.
 */
export function EditChannelConnectionModal(props: EditChannelConnectionModalProps) {
  return <EditChannelConnectionModalInner key={props.connection?.id ?? "empty"} {...props} />;
}

function EditChannelConnectionModalInner({
  open,
  connection,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: EditChannelConnectionModalProps) {
  const [shopName, setShopName] = useState(() => connection?.shop_name ?? "");
  const [status, setStatus] = useState<SalesChannelConnectionStatus>(
    () => connection?.status ?? "CHANNEL_CONNECTED",
  );
  const [bufferQty, setBufferQty] = useState(() =>
    connection ? String(connection.buffer_qty) : "0",
  );
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!connection) return;
    await onSave(connection.id, {
      shop_name: shopName.trim(),
      status,
      buffer_qty: Math.max(0, Math.floor(Number(bufferQty) || 0)),
      ...(accessToken.trim() ? { access_token: accessToken.trim() } : {}),
      ...(refreshToken.trim() ? { refresh_token: refreshToken.trim() } : {}),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title="Edit Store Connection"
      titleId="edit-channel-connection-title"
      titleBadge={
        connection ? (
          <span className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted">
            {connection.external_shop_id}
          </span>
        ) : undefined
      }
      subtitle="Update store metadata, connection status, safety stock buffer, or rotate tokens."
      panelClassName="w-full max-w-xl"
      errorMessage={errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      submitLabel={submitting ? "Saving..." : "Save Connection"}
      submitIcon={<Save className="size-3.5" aria-hidden />}
      submitting={submitting}
      submitDisabled={!connection}
    >
      {connection ? (
        <ErpSplitFormCanvas>
          <section className="pb-5">
            <ErpSheetSummaryStrip
              items={[
                {
                  label: "Provider",
                  value: CHANNEL_PROVIDER_LABEL[connection.provider] ?? connection.provider,
                },
                {
                  label: "Branch",
                  value: connection.branch_name ?? connection.branch_id,
                },
              ]}
            />
          </section>

          <section className="grid gap-4 py-5 sm:grid-cols-2">
            <ErpFormField label="Store Name" htmlFor="edit-channel-shop-name">
              <ErpInput
                id="edit-channel-shop-name"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Marketplace store display name"
                maxLength={150}
              />
            </ErpFormField>

            <ErpFormField label="Connection Status" htmlFor="edit-channel-status">
              <ErpSelect
                id="edit-channel-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as SalesChannelConnectionStatus)}
              >
                <option value="CHANNEL_CONNECTED">Connected</option>
                <option value="TOKEN_EXPIRED">Token Expired</option>
                <option value="DISCONNECTED">Disconnected</option>
              </ErpSelect>
            </ErpFormField>
          </section>

          <section className="py-5">
            <ErpFormField label="Safety Stock Buffer (Qty)" htmlFor="edit-channel-buffer">
              <ErpInput
                id="edit-channel-buffer"
                type="number"
                min={0}
                max={100000}
                value={bufferQty}
                onChange={(e) => setBufferQty(e.target.value)}
              />
            </ErpFormField>
          </section>

          <section className="grid gap-4 pt-5 sm:grid-cols-2">
            <ErpFormField
              label="Rotate Access Token (Optional)"
              htmlFor="edit-channel-access-token"
              hint="Leave blank to keep the existing encrypted token."
            >
              <ErpInput
                id="edit-channel-access-token"
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="Paste new access token"
              />
            </ErpFormField>

            <ErpFormField label="New Refresh Token (Optional)" htmlFor="edit-channel-refresh-token">
              <ErpInput
                id="edit-channel-refresh-token"
                type="password"
                value={refreshToken}
                onChange={(e) => setRefreshToken(e.target.value)}
                placeholder="Optional new refresh token"
              />
            </ErpFormField>
          </section>
        </ErpSplitFormCanvas>
      ) : null}
    </ErpSheetModal>
  );
}
