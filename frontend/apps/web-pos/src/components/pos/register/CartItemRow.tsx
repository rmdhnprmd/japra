"use client";

import type { CartLine } from "@/lib/pos/posCheckoutActions";
import { formatIdr, roundRupiah } from "@japra/shared";
import { ProductThumbnail } from "@japra/ui/product";
import { CartItemNoteEditor } from "./CartItemNoteEditor";
import { CartQtyStepper } from "./CartQtyStepper";

interface CartItemRowProps {
  line: CartLine;
  onUpdateQty: (productId: string, uomName: string, deltaOrExact: number, exact?: boolean) => void;
  onChangeUom: (productId: string, oldUom: string, newUom: string) => void;
  onUpdateNote: (productId: string, uomName: string, note: string) => void;
}

export function CartItemRow({
  line,
  onUpdateQty,
  onChangeUom,
  onUpdateNote,
}: CartItemRowProps) {
  const lineSubtotal = Math.max(0, roundRupiah(line.qty * line.unit_price - line.discount_amount));
  const uomOptions = [
    { uom_name: line.base_uom, sell_price: line.base_sell_price },
    ...line.uoms.filter((u) => u.uom_name !== line.base_uom),
  ];

  return (
    <div className="flex items-start gap-3 py-3">
      <ProductThumbnail
        imageDataUrl={line.image_data_url}
        iconKey={line.category_icon_key}
        name={line.product_name}
        size="thumb"
        className="size-12 shrink-0 rounded-[var(--r-thumb)]"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-1 font-display text-xs font-bold text-ink sm:text-sm">
            {line.qty}× {line.product_name}
          </p>
          <span className="shrink-0 font-mono text-xs font-bold text-ink tabular-nums">
            {formatIdr(lineSubtotal)}
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className="font-mono tabular-nums">{formatIdr(line.unit_price)}</span>
            {uomOptions.length > 1 ? (
              <select
                id={`pos-uom-${line.product_id}-${line.uom_name}`}
                name={`uom_${line.product_id}`}
                aria-label={`Pilih satuan ${line.product_name}`}
                value={line.uom_name}
                onChange={(e) => onChangeUom(line.product_id, line.uom_name, e.target.value)}
                className="h-6 cursor-pointer rounded-full border border-line bg-surface-2 px-2 font-mono text-[10px] font-semibold text-ink focus:border-accent focus:outline-none"
              >
                {uomOptions.map((u) => (
                  <option key={u.uom_name} value={u.uom_name}>
                    /{u.uom_name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-mono">/{line.uom_name}</span>
            )}
          </div>

          <CartQtyStepper
            qty={line.qty}
            productName={line.product_name}
            onDecrement={() => onUpdateQty(line.product_id, line.uom_name, -1)}
            onIncrement={() => onUpdateQty(line.product_id, line.uom_name, 1)}
          />
        </div>

        <CartItemNoteEditor
          note={line.note}
          productName={line.product_name}
          onSave={(note) => onUpdateNote(line.product_id, line.uom_name, note)}
        />
      </div>
    </div>
  );
}
