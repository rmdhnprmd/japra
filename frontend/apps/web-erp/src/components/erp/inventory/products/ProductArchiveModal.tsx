"use client";

import type { ProductDto } from "@japra/api-contract";
import { Archive, ShieldAlert } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { summarizeProductStock } from "./productStockUtils";

const qtyFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

interface ProductArchiveModalProps {
  open: boolean;
  product: ProductDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (productId: string) => Promise<boolean>;
}

/** Confirmation sheet for archiving an active inventory product while keeping historical stock records intact. */
export function ProductArchiveModal({
  open,
  product,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: ProductArchiveModalProps) {
  const summary = product ? summarizeProductStock(product) : null;
  const showStockStrip = Boolean(
    product?.is_stock_tracked &&
      summary &&
      (summary.onHandQty > 0 || summary.inTransitQty > 0),
  );

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(product)}
      onClose={onClose}
      onExited={onExited}
      title="Archive Product"
      titleId="archive-product-modal-title"
      code={product?.sku}
      codeTitle="Product SKU"
      subtitle={product?.name}
      panelClassName="w-full max-w-md"
      submitting={submitting}
      cancelLabel="Cancel"
      confirmLabel={submitting ? "Archiving..." : "Archive Product"}
      confirmIcon={<Archive className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Soft archive · Stock ledger & history preserved"
      errorTitle="Unable to Archive"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (product) return onConfirm(product.id);
      }}
    >
      {showStockStrip && summary ? (
        <section className="pb-5">
          <ErpSheetSummaryStrip
            items={[
              {
                label: "On-Hand Qty",
                value: `${qtyFormatter.format(summary.onHandQty)} ${product?.base_uom ?? ""}`.trim(),
                mono: true,
                tone: "default",
              },
              {
                label: "In-Transit Qty",
                value: `${qtyFormatter.format(summary.inTransitQty)} ${product?.base_uom ?? ""}`.trim(),
                mono: true,
                tone: summary.inTransitQty > 0 ? "danger" : "muted",
              },
            ]}
          />
        </section>
      ) : null}

      <section className="py-5 first:pt-0">
        <p className="text-[13px] leading-relaxed text-muted">
          This product will be hidden from POS and active catalogs while
          preserving all stock movements, purchase orders, and transaction
          history for audit records.
        </p>
      </section>

      <section className="pt-5">
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="warning"
          title="Reversible Action"
        >
          Archived products can be restored anytime from the Archived tab as
          long as their SKU has not been reused by another active product.
        </ErpGovernanceNote>
      </section>
    </ErpSheetConfirmModal>
  );
}
