"use client";

import type { PosCatalogProductDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { cn } from "@japra/ui";
import { ProductThumbnail } from "@japra/ui/product";
import { Minus, Plus } from "lucide-react";
import { usePosMessages } from "@/components/pos/usePosLocale";

interface CatalogProductCardProps {
  product: PosCatalogProductDto;
  baseQtyInCart: number;
  disabled: boolean;
  onAdd: (product: PosCatalogProductDto, uomName?: string) => void;
  onUpdateQty: (productId: string, uomName: string, deltaOrExact: number, exact?: boolean) => void;
}

export function CatalogProductCard({
  product,
  baseQtyInCart,
  disabled,
  onAdd,
  onUpdateQty,
}: CatalogProductCardProps) {
  const m = usePosMessages();
  const isOutOfStock = product.is_stock_tracked && product.available_qty <= 0;
  const stockLabel = !product.is_stock_tracked
    ? m.pos.register.serviceBadge
    : isOutOfStock
      ? m.pos.register.outOfStockBadge
      : `Stok ${product.available_qty}`;
  const descriptionText = product.short_description?.trim() || `SKU · ${product.sku}`;

  return (
    <article
      className={cn(
        "group flex flex-col rounded-[var(--r-card)] border border-line bg-surface p-3 shadow-[var(--shadow-card)] transition duration-150",
        disabled
          ? "opacity-60"
          : "hover:border-accent-border/75 hover:shadow-[var(--shadow-card-hover)]",
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAdd(product, product.base_uom)}
        className="w-full cursor-pointer text-left disabled:cursor-not-allowed"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--r-thumb)] bg-surface-2">
          <ProductThumbnail
            imageDataUrl={product.image_data_url}
            iconKey={product.category_icon_key}
            name={product.name}
            categoryLabel={product.category_name}
            size="card"
            className="h-full w-full transition duration-300 group-hover:scale-[1.03]"
          />
          <span
            className={cn(
              "absolute right-2 top-2 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold backdrop-blur-md",
              isOutOfStock
                ? "border-[var(--warning-border)] bg-tint-peach/95 text-[var(--tint-ink-peach)]"
                : "border-white/50 bg-glass-strong/90 text-ink shadow-xs",
            )}
          >
            {stockLabel}
          </span>
        </div>

        <h3 className="mt-2.5 line-clamp-1 font-display text-sm font-bold text-ink">
          {product.name}
        </h3>
        <p className="mt-0.5 line-clamp-2 min-h-[2rem] text-xs leading-snug text-muted">
          {descriptionText}
        </p>
      </button>

      {product.uoms.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {product.uoms.map((u) => (
            <button
              key={u.uom_name}
              type="button"
              disabled={disabled}
              onClick={() => onAdd(product, u.uom_name)}
              className="cursor-pointer rounded-full border border-line bg-surface-2 px-2 py-0.5 font-mono text-[10px] font-medium text-muted transition hover:border-accent-border hover:bg-accent-soft hover:text-accent-text disabled:cursor-not-allowed"
            >
              {u.uom_name} · {formatIdr(u.sell_price)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t border-line/60 pt-2.5 sm:flex-nowrap sm:gap-2">
        <div className="min-w-0 leading-tight">
          <p className="font-display text-xs font-extrabold text-ink tabular-nums sm:text-sm">
            {formatIdr(product.sell_price)}
          </p>
          <p className="font-mono text-[10px] text-muted">/{product.base_uom}</p>
        </div>

        {baseQtyInCart > 0 ? (
          <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onUpdateQty(product.id, product.base_uom, -1)}
              aria-label={`Kurangi ${product.name}`}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-surface text-ink transition hover:bg-surface-3 disabled:cursor-not-allowed"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-[20px] text-center font-mono text-xs font-bold text-ink tabular-nums">
              {baseQtyInCart}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onUpdateQty(product.id, product.base_uom, 1)}
              aria-label={`Tambah ${product.name}`}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full bg-contrast text-contrast-ink transition hover:bg-contrast-hover disabled:cursor-not-allowed"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAdd(product, product.base_uom)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[image:var(--accent-gradient)] px-2.5 py-1.5 text-[11px] font-bold text-accent-ink shadow-2xs transition hover:brightness-105 active:scale-[0.97] disabled:cursor-not-allowed sm:px-3 sm:text-xs"
          >
            {m.pos.register.addCardBtn}
          </button>
        )}
      </div>
    </article>
  );
}
