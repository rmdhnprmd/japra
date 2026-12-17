import type { PosHeartbeatResultDto, PosOrderType, PosQrisIntentDto } from "@japra/api-contract";
import { posApiRequest, type PosCredentials } from "./posApiCore";

export function sendPosHeartbeat(
  creds: PosCredentials,
  payload: {
    client_time_utc: string;
    manual_clock_calibrated?: boolean;
    pending_queue_count: number;
    oldest_unsynced_tx_at?: string | null;
    pending_client_uuids: string[];
  },
) {
  return posApiRequest<{ data: PosHeartbeatResultDto }>("/api/pos/heartbeat", {
    method: "POST",
    body: JSON.stringify(payload),
  }, creds);
}

export function syncPosOfflineBatch(
  creds: PosCredentials,
  payload: {
    batch_idempotency_key: string;
    client_time_utc: string;
    manual_clock_calibrated?: boolean;
    shifts: unknown[];
    orders: unknown[];
    voids?: unknown[];
  },
) {
  return posApiRequest<{
    status?: string;
    batch_id?: string;
    batch_idempotency_key?: string;
    total_receipts?: number;
    data?: { batch_id: string };
    rule_code?: string;
    user_message?: string;
    message?: string;
  }>("/api/pos/sync", {
    method: "POST",
    headers: { "Idempotency-Key": payload.batch_idempotency_key },
    body: JSON.stringify(payload),
  }, creds);
}

export function pollSyncBatchStatus(creds: PosCredentials, batchId: string) {
  return posApiRequest<{
    data: {
      batch_id: string;
      status: string;
      committed_client_uuids: string[];
      resolved_client_uuids: string[];
      quarantined_acknowledged_uuids: string[];
      failed_items: Array<{ client_generated_uuid: string; error_code: string; failure_reason: string }>;
    };
  }>(`/api/pos/sync/batch/${batchId}`, { method: "GET" }, creds);
}

export function createQrisCheckoutIntent(
  creds: PosCredentials,
  payload: {
    pos_shift_id: string;
    client_generated_uuid: string;
    customer_id?: string | null;
    order_type?: PosOrderType;
    order_label?: string | null;
    discount_amount: number;
    voucher_code?: string | null;
    redeemed_points?: number;
    qris_amount?: number;
    qris_channel_id?: string | null;
    payments?: unknown[];
    lines: Array<{
      product_id: string;
      uom_name: string;
      qty: number;
      unit_price_snapshot: number;
      tax_rate_snapshot: number;
      discount_amount: number;
      note?: string | null;
    }>;
  },
) {
  return posApiRequest<{ data: PosQrisIntentDto; error?: string; message?: string; user_message?: string }>(
    "/api/pos/checkout-intents/qris",
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function checkQrisCheckoutStatus(creds: PosCredentials, intentId: string) {
  return posApiRequest<{ data: PosQrisIntentDto }>(
    `/api/pos/checkout-intents/${intentId}`,
    { method: "GET" },
    creds,
  );
}
