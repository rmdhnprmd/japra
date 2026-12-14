"use client";

import type { SalesChannelProvider } from "@japra/api-contract";
import { Store } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

export interface BranchOption {
  id: string;
  code: string;
  name: string;
}

export interface CreateChannelStorePayload {
  branch_id: string;
  provider: SalesChannelProvider;
  external_shop_id: string;
  shop_name?: string;
  access_token: string;
  refresh_token?: string;
  buffer_qty?: number;
}

interface ConnectChannelStoreModalProps {
  open: boolean;
  branches: BranchOption[];
  defaultBranchId?: string | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (payload: CreateChannelStorePayload) => Promise<boolean>;
}

/**
 * Modal for connecting a Shopee, Tokopedia, or TikTok Shop store to a branch.
 */
export function ConnectChannelStoreModal(props: ConnectChannelStoreModalProps) {
  const [session, setSession] = useState(0);
  return (
    <ConnectChannelStoreModalInner
      key={session}
      {...props}
      onExited={() => {
        setSession((n) => n + 1);
        props.onExited?.();
      }}
    />
  );
}

function ConnectChannelStoreModalInner({
  open,
  branches,
  defaultBranchId,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: ConnectChannelStoreModalProps) {
  const [branchId, setBranchId] = useState(() => defaultBranchId || branches[0]?.id || "");
  const [provider, setProvider] = useState<SalesChannelProvider>("SHOPEE");
  const [externalShopId, setExternalShopId] = useState("");
  const [shopName, setShopName] = useState("");
  const [bufferQty, setBufferQty] = useState("0");
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveBranchId = branchId || defaultBranchId || branches[0]?.id || "";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!effectiveBranchId) {
      setLocalError("Select a branch for this store connection.");
      return;
    }
    if (!externalShopId.trim()) {
      setLocalError("Enter the marketplace External Shop ID.");
      return;
    }
    if (!accessToken.trim()) {
      setLocalError("Enter the marketplace API Access Token.");
      return;
    }
    setLocalError(null);
    await onSave({
      branch_id: effectiveBranchId,
      provider,
      external_shop_id: externalShopId.trim(),
      shop_name: shopName.trim() || undefined,
      access_token: accessToken.trim(),
      refresh_token: refreshToken.trim() || undefined,
      buffer_qty: Math.max(0, Math.floor(Number(bufferQty) || 0)),
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title="Connect Marketplace Store"
      titleId="connect-channel-store-title"
      subtitle="Bind Shopee, Tokopedia, or TikTok Shop credentials to sync branch inventory and orders."
      panelClassName="w-full max-w-xl"
      errorMessage={localError ?? errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      submitLabel={submitting ? "Connecting..." : "Connect Store"}
      submitIcon={<Store className="size-3.5" aria-hidden />}
      submitting={submitting}
    >
      <ErpSplitFormCanvas>
        <section className="grid gap-4 pb-5 sm:grid-cols-2">
          <ErpFormField label="Target Branch" htmlFor="channel-connect-branch" required>
            <ErpSelect
              id="channel-connect-branch"
              value={effectiveBranchId}
              onChange={(e) => setBranchId(e.target.value)}
              required
            >
              {branches.length === 0 ? (
                <option value="">No active branch</option>
              ) : (
                branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField label="Marketplace Provider" htmlFor="channel-connect-provider" required>
            <ErpSelect
              id="channel-connect-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as SalesChannelProvider)}
            >
              <option value="SHOPEE">Shopee</option>
              <option value="TOKOPEDIA">Tokopedia</option>
              <option value="TIKTOK_SHOP">TikTok Shop</option>
            </ErpSelect>
          </ErpFormField>
        </section>

        <section className="grid gap-4 py-5 sm:grid-cols-2">
          <ErpFormField label="External Shop ID" htmlFor="channel-connect-shop-id" required>
            <ErpInput
              id="channel-connect-shop-id"
              value={externalShopId}
              onChange={(e) => setExternalShopId(e.target.value)}
              placeholder="e.g. 90128344"
              maxLength={100}
              required
            />
          </ErpFormField>

          <ErpFormField label="Store Name (Optional)" htmlFor="channel-connect-shop-name">
            <ErpInput
              id="channel-connect-shop-name"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="e.g. Japra Official Jakarta"
              maxLength={150}
            />
          </ErpFormField>
        </section>

        <section className="grid gap-4 py-5 sm:grid-cols-2">
          <ErpFormField label="Access Token" htmlFor="channel-connect-access-token" required>
            <ErpInput
              id="channel-connect-access-token"
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Paste encrypted API token"
              required
            />
          </ErpFormField>

          <ErpFormField label="Refresh Token (Optional)" htmlFor="channel-connect-refresh-token">
            <ErpInput
              id="channel-connect-refresh-token"
              type="password"
              value={refreshToken}
              onChange={(e) => setRefreshToken(e.target.value)}
              placeholder="Optional refresh token"
            />
          </ErpFormField>
        </section>

        <section className="py-5">
          <ErpFormField
            label="Safety Stock Buffer (Qty)"
            htmlFor="channel-connect-buffer"
            hint="Units withheld from marketplace stock push to prevent overselling."
          >
            <ErpInput
              id="channel-connect-buffer"
              type="number"
              min={0}
              max={100000}
              value={bufferQty}
              onChange={(e) => setBufferQty(e.target.value)}
            />
          </ErpFormField>
        </section>

        <section className="pt-5">
          <ErpGovernanceNote icon={Store} tone="accent" title="Encrypted Token Storage">
            Access and refresh tokens are encrypted at rest before saving and never returned in API responses.
          </ErpGovernanceNote>
        </section>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
