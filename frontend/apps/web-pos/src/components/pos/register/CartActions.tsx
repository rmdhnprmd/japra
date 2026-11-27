"use client";

import { PosButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { CreditCard, Pause } from "lucide-react";

interface CartActionsProps {
  hasItems: boolean;
  checkoutBlocked: boolean;
  onHold: () => void;
  onCheckout: () => void;
}

export function CartActions({
  hasItems,
  checkoutBlocked,
  onHold,
  onCheckout,
}: CartActionsProps) {
  const m = usePosMessages();

  return (
    <div className="grid grid-cols-2 gap-2.5 pt-1">
      <PosButton
        variant="secondary"
        size="md"
        disabled={!hasItems || checkoutBlocked}
        leftIcon={<Pause className="size-3.5" aria-hidden />}
        onClick={onHold}
      >
        {m.pos.register.holdBill} (F4)
      </PosButton>

      <PosButton
        variant="contrast"
        size="lg"
        disabled={checkoutBlocked}
        leftIcon={<CreditCard className="size-4" aria-hidden />}
        onClick={onCheckout}
      >
        {m.pos.register.payNow} (F9)
      </PosButton>
    </div>
  );
}
