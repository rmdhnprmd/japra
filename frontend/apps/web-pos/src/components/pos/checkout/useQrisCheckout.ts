"use client";

import type { PosQrisIntentDto } from "@japra/api-contract";
import { checkQrisCheckoutStatus, createQrisCheckoutIntent, extractPosApiError } from "@/lib/pos/posApiClient";
import { getPosEchoHandle, usePosRealtimeState } from "@/lib/pos/posEchoClient";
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

interface PosPaymentReceivedPayload {
  intentId?: string;
  paymentStatus?: string;
  posOrderId?: string | null;
  receiptNumber?: string | null;
  conflictDetected?: boolean;
}

/** Manages dynamic QRIS intent creation, Reverb WebSocket live status, fallback polling, and retry verification. */
export function useQrisCheckout({ pos, setBusy, setError, onSettled }: UseQrisCheckoutOptions) {
  const [qrisIntent, setQrisIntent] = useState<PosQrisIntentDto | null>(null);
  const [qrisSecondsLeft, setQrisSecondsLeft] = useState(180);
  const [qrisUnverified, setQrisUnverified] = useState(false);

  const onSettledRef = useRef(onSettled);
  const settledIntentIdRef = useRef<string | null>(null);
  useEffect(() => {
    onSettledRef.current = onSettled;
  }, [onSettled]);

  const applySettled = useCallback(
    async (intent: PosQrisIntentDto) => {
      if (settledIntentIdRef.current === intent.intent_id) {
        return;
      }
      settledIntentIdRef.current = intent.intent_id;
      const receiptNo = intent.receipt_number ?? "QRIS-SETTLED";
      pos.clearCart();
      onSettledRef.current(receiptNo, intent.gross_amount);
      notify.success("Pembayaran QRIS berhasil.", { description: `Struk: ${receiptNo}` });
      await pos.refreshBootstrap();
    },
    [pos],
  );

  const tenantId = pos.bootstrap?.tenant.id ?? null;
  const deviceId = pos.credentials.deviceId;
  const realtimeEnabled = Boolean(
    qrisIntent && qrisIntent.status === "PENDING" && !qrisUnverified && tenantId && deviceId,
  );
  const realtimeState = usePosRealtimeState(pos.credentials, realtimeEnabled);

  // Real-time WebSocket listener for QRIS payment settlement/expiry
  useEffect(() => {
    if (!qrisIntent || qrisIntent.status !== "PENDING" || qrisUnverified || !tenantId || !deviceId) {
      return;
    }

    const handle = getPosEchoHandle(pos.credentials);
    if (!handle) {
      return;
    }

    const channelName = `tenant.${tenantId}.pos-device.${deviceId}`;
    const channel = handle.echo.private(channelName);

    const onPaymentReceived = (payload: PosPaymentReceivedPayload) => {
      if (!payload?.intentId || payload.intentId !== qrisIntent.intent_id) {
        return;
      }

      const nextStatus = (payload.paymentStatus ?? "").toUpperCase();
      if (nextStatus === "SETTLED") {
        const settledIntent: PosQrisIntentDto = {
          ...qrisIntent,
          status: "SETTLED",
          receipt_number: payload.receiptNumber ?? qrisIntent.receipt_number,
          pos_order_id: payload.posOrderId ?? qrisIntent.pos_order_id,
          conflict_detected: Boolean(payload.conflictDetected),
        };
        setQrisIntent(settledIntent);
        void applySettled(settledIntent);
      } else if (nextStatus === "EXPIRED" || nextStatus === "FAILED") {
        setQrisIntent((prev) => (prev ? { ...prev, status: nextStatus } : prev));
        setError(
          nextStatus === "EXPIRED"
            ? "Kode QRIS telah kedaluwarsa. Silakan buat kode QRIS baru."
            : "Pembayaran QRIS gagal diproses.",
        );
      }
    };

    channel.listen("Pos.PosPaymentReceivedEvent", onPaymentReceived);

    return () => {
      channel.stopListening("Pos.PosPaymentReceivedEvent", onPaymentReceived);
    };
  }, [applySettled, deviceId, pos.credentials, qrisIntent, qrisUnverified, setError, tenantId]);

  // Countdown timer + safe fallback polling ONLY when WebSocket is disconnected/unavailable
  useEffect(() => {
    if (!qrisIntent || qrisIntent.status !== "PENDING" || qrisUnverified) return;

    const tick = window.setInterval(() => {
      setQrisSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1_000);

    if (realtimeState === "connected") {
      return () => {
        window.clearInterval(tick);
      };
    }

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

    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [applySettled, pos, qrisIntent, qrisUnverified, realtimeState]);

  async function startQris(options?: {
    qrisAmount?: number;
    qrisChannelId?: string | null;
    payments?: unknown[];
    voucherCode?: string | null;
    voucherDiscountAmount?: number;
    redeemedPoints?: number;
  }) {
    if (!pos.activeShift) return;
    setBusy(true);
    setError(null);
    setQrisUnverified(false);
    settledIntentIdRef.current = null;

    const combinedDiscount = pos.cartDiscountAmount + (options?.voucherDiscountAmount ?? 0);

    const res = await createQrisCheckoutIntent(pos.credentials, {
      pos_shift_id: pos.activeShift.id,
      client_generated_uuid: generateUuidV7(),
      customer_id: pos.selectedCustomer?.id ?? null,
      order_type: pos.orderType,
      order_label: pos.orderLabel.trim() || null,
      discount_amount: combinedDiscount,
      voucher_code: options?.voucherCode ?? null,
      redeemed_points: options?.redeemedPoints ?? 0,
      ...(options?.qrisAmount !== undefined ? { qris_amount: options.qrisAmount } : {}),
      ...(options?.qrisChannelId ? { qris_channel_id: options.qrisChannelId } : {}),
      ...(options?.payments && options.payments.length > 0 ? { payments: options.payments } : {}),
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
    realtimeState,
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
