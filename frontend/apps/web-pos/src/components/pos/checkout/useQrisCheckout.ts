"use client";

import type { PosQrisIntentDto } from "@japra/api-contract";
import { checkQrisCheckoutStatus, createQrisCheckoutIntent, extractPosApiError } from "@/lib/pos/posApiClient";
import type { PosSessionContextValue } from "@/lib/pos/PosSessionContext";
import { generateUuidV7 } from "@japra/shared";
import { notify } from "@japra/ui/toast";
import { useCallback, useEffect, useRef, useState } from "react";

interface UseQrisCheckoutOptions {
  pos: PosSessionContextValue;
  setBusy: (busy: boolean) => void;
  setError: (error: string | null) => void;
  onSettled: (receiptNumber: string, totalAmount?: number) => void;
}

/** Manages dynamic QRIS intent creation, status polling, countdown timer, and retry verification. */
export function useQrisCheckout({ pos, setBusy, setError, onSettled }: UseQrisCheckoutOptions) {
  const [qrisIntent, setQrisIntent] = useState<PosQrisIntentDto | null>(null);
  const [qrisSecondsLeft, setQrisSecondsLeft] = useState(180);
  const [qrisUnverified, setQrisUnverified] = useState(false);

  const onSettledRef = useRef(onSettled);
  useEffect(() => {
    onSettledRef.current = onSettled;
  }, [onSettled]);

  const applySettled = useCallback(
    async (intent: PosQrisIntentDto) => {
      const receiptNo = intent.receipt_number ?? "QRIS-SETTLED";
      pos.clearCart();
      onSettledRef.current(receiptNo, intent.gross_amount);
      notify.success("Pembayaran QRIS berhasil.", { description: `Struk: ${receiptNo}` });
      await pos.refreshBootstrap();
    },
    [pos],
  );

  useEffect(() => {
    if (!qrisIntent || qrisIntent.status !== "PENDING" || qrisUnverified) return;

    const poll = window.setInterval(async () => {
      const res = await checkQrisCheckoutStatus(pos.credentials, qrisIntent.intent_id);
      if (!res.ok) {
        if (res.networkError) {
          pos.markOffline();
          setQrisUnverified(true);
        }
        return;
      }
      setQrisIntent(res.data.data);
      if (res.data.data.status === "SETTLED") {
        await applySettled(res.data.data);
      }
    }, 3_000);

    const tick = window.setInterval(() => {
      setQrisSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1_000);

    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [applySettled, pos, qrisIntent, qrisUnverified]);

  async function startQris() {
    if (!pos.activeShift) return;
    setBusy(true);
    setError(null);
    setQrisUnverified(false);

    const res = await createQrisCheckoutIntent(pos.credentials, {
      pos_shift_id: pos.activeShift.id,
      client_generated_uuid: generateUuidV7(),
      customer_id: pos.selectedCustomer?.id ?? null,
      order_type: pos.orderType,
      order_label: pos.orderLabel.trim() || null,
      discount_amount: pos.cartDiscountAmount,
      lines: pos.cartLines.map((l) => ({
        product_id: l.product_id,
        uom_name: l.uom_name,
        qty: l.qty,
        unit_price_snapshot: l.unit_price,
        tax_rate_snapshot: l.tax_rate > 1 ? l.tax_rate / 100 : l.tax_rate,
        discount_amount: l.discount_amount,
        note: l.note ?? null,
      })),
    });
    setBusy(false);

    if (!res.ok) {
      if (res.networkError) {
        pos.markOffline();
        setQrisUnverified(true);
      } else {
        const msg = extractPosApiError(res.data, "Gagal membuat kode QRIS dinamis.");
        setError(msg);
        notify.error(msg);
      }
      return;
    }

    setQrisIntent(res.data.data);
    setQrisSecondsLeft(180);
  }

  async function retryCheck() {
    if (!qrisIntent) return;
    setBusy(true);
    setError(null);
    setQrisUnverified(false);
    const chk = await checkQrisCheckoutStatus(pos.credentials, qrisIntent.intent_id);
    setBusy(false);
    if (!chk.ok) {
      if (chk.networkError) {
        pos.markOffline();
        setQrisUnverified(true);
      } else {
        const msg = extractPosApiError(chk.data, "Gagal memeriksa status pembayaran QRIS.");
        setError(msg);
        setQrisUnverified(true);
      }
      return;
    }
    setQrisIntent(chk.data.data);
    if (chk.data.data.status === "SETTLED") {
      await applySettled(chk.data.data);
    }
  }

  return {
    qrisIntent,
    qrisSecondsLeft,
    qrisUnverified,
    startQris,
    retryCheck,
    markUnverified: () => setQrisUnverified(true),
    resetUnverified: () => setQrisUnverified(false),
    abortPolling: () => {
      setQrisIntent(null);
      setQrisUnverified(false);
    },
  };
}
