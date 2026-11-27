"use client";

import { PosEmptyState } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { ShoppingBag } from "lucide-react";
import { CartActions } from "./CartActions";
import { CartHeader } from "./CartHeader";
import { CartItemRow } from "./CartItemRow";
import { CartOrderMetaBar } from "./CartOrderMetaBar";
import { CartTotals } from "./CartTotals";
import { CrmCustomerPicker } from "./CrmCustomerPicker";

interface CartSummaryPanelProps {
  pos: PosSessionContextValue;
  checkoutBlocked: boolean;
  onHold: () => void;
  onCheckout: () => void;
  showHeader?: boolean;
}

export function CartSummaryPanel({
  pos,
  checkoutBlocked,
  onHold,
  onCheckout,
  showHeader = true,
}: CartSummaryPanelProps) {
  const m = usePosMessages();
  const hasItems = pos.cartLines.length > 0;
  const totalItemsQty = pos.cartLines.reduce((sum, l) => sum + l.qty, 0);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[var(--r-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
      {showHeader ? (
        <CartHeader
          title={pos.activeBillLabel}
          totalItemsQty={totalItemsQty}
          hasItems={hasItems}
          onClear={pos.clearCart}
        />
      ) : null}

      <CartOrderMetaBar
        orderType={pos.orderType}
        orderLabel={pos.orderLabel}
        onChangeOrderType={pos.setOrderType}
        onChangeOrderLabel={pos.setOrderLabel}
      />

      <div className="flex-1 overflow-y-auto px-4">
        {!hasItems ? (
          <div className="py-6">
            <PosEmptyState
              compact
              icon={<ShoppingBag className="size-5" aria-hidden />}
              title={m.pos.register.emptyCartTitle}
              description={m.pos.register.emptyCart}
            />
          </div>
        ) : (
          <div className="divide-y divide-line">
            {pos.cartLines.map((line) => (
              <CartItemRow
                key={`${line.product_id}-${line.uom_name}`}
                line={line}
                onUpdateQty={pos.updateLineQty}
                onChangeUom={pos.changeLineUom}
                onUpdateNote={pos.updateLineNote}
              />
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line bg-surface-2/35 p-4">
        <CrmCustomerPicker
          isOnline={pos.isOnline}
          credentials={pos.credentials}
          selectedCustomer={pos.selectedCustomer}
          onSelectCustomer={pos.setSelectedCustomer}
        />

        <CartTotals
          totals={pos.cartTotals}
          discountAmount={pos.cartDiscountAmount}
          isTaxInclusive={pos.bootstrap?.branch.is_tax_inclusive ?? false}
          onChangeDiscount={pos.setCartDiscountAmount}
        />

        <CartActions
          hasItems={hasItems}
          checkoutBlocked={checkoutBlocked}
          onHold={onHold}
          onCheckout={onCheckout}
        />
      </div>
    </div>
  );
}
