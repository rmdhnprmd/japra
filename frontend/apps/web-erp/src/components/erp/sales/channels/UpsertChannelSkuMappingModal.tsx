"use client";

import type {
  ChannelSkuMappingRecord,
  ProductDto,
  SalesChannelConnectionRecord,
} from "@japra/api-contract";
import { Link2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { ErpSplitFormCanvas } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { CHANNEL_PROVIDER_LABEL } from "./salesChannelsHelpers";

export interface UpsertChannelSkuPayload {
  connection_id: string;
  external_sku_id: string;
  external_variant_id?: string | null;
  product_id: string;
  product_uom_id?: string | null;
}

interface UpsertChannelSkuMappingModalProps {
  open: boolean;
  initialMapping: ChannelSkuMappingRecord | null;
  connections: SalesChannelConnectionRecord[];
  products: ProductDto[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSave: (payload: UpsertChannelSkuPayload) => Promise<boolean>;
}

/**
 * Modal for mapping an external marketplace SKU/variant to an internal ERP Product and UOM.
 */
export function UpsertChannelSkuMappingModal(props: UpsertChannelSkuMappingModalProps) {
  const [session, setSession] = useState(0);
  return (
    <UpsertChannelSkuMappingModalInner
      key={`${props.initialMapping?.id ?? "new"}-${session}`}
      {...props}
      onExited={() => {
        setSession((n) => n + 1);
        props.onExited?.();
      }}
    />
  );
}

function UpsertChannelSkuMappingModalInner({
  open,
  initialMapping,
  connections,
  products,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSave,
}: UpsertChannelSkuMappingModalProps) {
  const [connectionId, setConnectionId] = useState(
    () => initialMapping?.connection_id ?? connections[0]?.id ?? "",
  );
  const [externalSkuId, setExternalSkuId] = useState(
    () => initialMapping?.external_sku_id ?? "",
  );
  const [externalVariantId, setExternalVariantId] = useState(
    () => initialMapping?.external_variant_id ?? "",
  );
  const [productId, setProductId] = useState(
    () => initialMapping?.product_id ?? products[0]?.id ?? "",
  );
  const [productUomId, setProductUomId] = useState(
    () => initialMapping?.product_uom_id ?? "",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveConnectionId = connectionId || connections[0]?.id || "";
  const effectiveProductId = productId || products[0]?.id || "";

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === effectiveProductId) ?? null,
    [products, effectiveProductId],
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!effectiveConnectionId) {
      setLocalError("Select a connected marketplace store.");
      return;
    }
    if (!externalSkuId.trim()) {
      setLocalError("Enter the external marketplace SKU.");
      return;
    }
    if (!effectiveProductId) {
      setLocalError("Select an internal ERP product.");
      return;
    }
    setLocalError(null);
    await onSave({
      connection_id: effectiveConnectionId,
      external_sku_id: externalSkuId.trim(),
      external_variant_id: externalVariantId.trim() || null,
      product_id: effectiveProductId,
      product_uom_id: productUomId || null,
    });
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      title={initialMapping ? "Update SKU Mapping" : "Map Marketplace SKU"}
      titleId="upsert-channel-sku-mapping-title"
      subtitle="Link an external marketplace SKU to an internal ERP product so synced orders reserve stock cleanly."
      panelClassName="w-full max-w-xl"
      errorMessage={localError ?? errorMessage}
      onSubmit={(e) => void handleSubmit(e)}
      submitLabel={submitting ? "Saving..." : "Save Mapping"}
      submitIcon={<Link2 className="size-3.5" aria-hidden />}
      submitting={submitting}
      submitDisabled={connections.length === 0}
    >
      <ErpSplitFormCanvas>
        <section className="space-y-4 pb-5">
          <ErpFormField label="Store Connection" htmlFor="sku-mapping-connection" required>
            <ErpSelect
              id="sku-mapping-connection"
              value={effectiveConnectionId}
              onChange={(e) => setConnectionId(e.target.value)}
              disabled={Boolean(initialMapping)}
              required
            >
              {connections.length === 0 ? (
                <option value="">Connect a store first</option>
              ) : (
                connections.map((conn) => (
                  <option key={conn.id} value={conn.id}>
                    {CHANNEL_PROVIDER_LABEL[conn.provider] ?? conn.provider} ·{" "}
                    {conn.shop_name || conn.external_shop_id}
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField label="External SKU ID" htmlFor="sku-mapping-external-sku" required>
              <ErpInput
                id="sku-mapping-external-sku"
                value={externalSkuId}
                onChange={(e) => setExternalSkuId(e.target.value)}
                placeholder="e.g. SHP-KOP-500G"
                maxLength={120}
                readOnly={Boolean(initialMapping)}
                required
              />
            </ErpFormField>

            <ErpFormField
              label="External Variant ID (Optional)"
              htmlFor="sku-mapping-external-variant"
            >
              <ErpInput
                id="sku-mapping-external-variant"
                value={externalVariantId}
                onChange={(e) => setExternalVariantId(e.target.value)}
                placeholder="e.g. VAR-ROAST-DARK"
                maxLength={120}
                readOnly={Boolean(initialMapping)}
              />
            </ErpFormField>
          </div>
        </section>

        <section className="grid gap-4 pt-5 sm:grid-cols-2">
          <ErpFormField label="Internal ERP Product" htmlFor="sku-mapping-product" required>
            <ErpSelect
              id="sku-mapping-product"
              value={effectiveProductId}
              onChange={(e) => {
                setProductId(e.target.value);
                setProductUomId("");
              }}
              required
            >
              {products.length === 0 ? (
                <option value="">No products loaded</option>
              ) : (
                products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))
              )}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField
            label="Product UOM (Optional)"
            htmlFor="sku-mapping-uom"
            hint={
              selectedProduct
                ? `Default base UOM: ${selectedProduct.base_uom}`
                : undefined
            }
          >
            <ErpSelect
              id="sku-mapping-uom"
              value={productUomId}
              onChange={(e) => setProductUomId(e.target.value)}
            >
              <option value="">Base UOM ({selectedProduct?.base_uom ?? "unit"})</option>
              {(selectedProduct?.uoms ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.uom_name} (×{u.conversion_to_base})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </section>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
