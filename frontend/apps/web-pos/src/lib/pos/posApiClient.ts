import type {
  PosBootstrapDto,
  PosCrmCustomerDto,
  PosHeartbeatResultDto,
  PosOrderDto,
  PosOrderType,
  PosPairDeviceResultDto,
  PosQrisIntentDto,
  PosRefundDto,
  PosReturnCondition,
  PosShiftDto,
} from "@japra/api-contract";
import { generateUuidV7, resolveApiBaseUrl } from "@japra/shared";
import { buildDpopHeader } from "./crypto";

const DEFAULT_API_BASE = "http://localhost:8000";
const DEFAULT_REQUEST_TIMEOUT_MS = 8_000;

export function getPosApiBaseUrl(): string {
  return resolveApiBaseUrl({
    configuredUrl: process.env.NEXT_PUBLIC_API_URL,
    useProxy: process.env.NEXT_PUBLIC_API_PROXY === "true",
    fallbackUrl: DEFAULT_API_BASE,
  });
}

export interface PosCredentials {
  deviceId: string | null;
  deviceToken: string | null;
}

export interface PosApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
  networkError?: boolean;
}

export async function posApiRequest<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  creds?: PosCredentials,
): Promise<PosApiResult<T>> {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getPosApiBaseUrl()}${cleanPath}`;
  const method = (init.method ?? "GET").toUpperCase();

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Japra-Surface", "pos");
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD" && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", generateUuidV7());
  }
  if (creds?.deviceId) {
    headers.set("X-POS-Device-Id", creds.deviceId);
    const dpop = await buildDpopHeader(method, cleanPath.split("?")[0] ?? cleanPath, creds.deviceId);
    if (dpop) {
      headers.set("X-POS-DPoP", dpop);
    }
  }
  if (creds?.deviceToken && !creds.deviceToken.startsWith("sandbox_")) {
    headers.set("Authorization", `Bearer ${creds.deviceToken}`);
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let timedOut = false;
  const externalSignal = init.signal;
  const onExternalAbort = () => controller?.abort();
  if (externalSignal && controller) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timeoutId =
    controller && !cleanPath.startsWith("/api/pos/sync")
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, DEFAULT_REQUEST_TIMEOUT_MS)
      : null;

  try {
    const res = await fetch(url, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
      ...(controller ? { signal: controller.signal } : {}),
    });
    const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
    const parsed = isJson ? await res.json().catch(() => ({})) : {};
    const isGatewayOrProxyDown =
      res.status === 502 || res.status === 503 || res.status === 504 || (res.status === 500 && !isJson);
    if (isGatewayOrProxyDown) {
      return {
        ok: false,
        status: res.status,
        networkError: true,
        data: {
          error: "NETWORK_ERROR",
          message: "Server POS tidak dapat dijangkau.",
        } as T,
      };
    }
    return { ok: res.ok, status: res.status, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      networkError: true,
      data: {
        error: "NETWORK_ERROR",
        message: timedOut
          ? "Server POS tidak merespons tepat waktu."
          : err instanceof Error
            ? err.message
            : "Koneksi jaringan tidak tersedia.",
      } as T,
    };
  } finally {
    if (timeoutId !== null) {
      globalThis.clearTimeout(timeoutId);
    }
    if (externalSignal && controller) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function exchangePosHandoff(payload: {
  handoff_code: string;
  device_id?: string | null;
  sandbox_preview?: boolean;
}) {
  return posApiRequest<{
    status: string;
    code?: string;
    message?: string;
    device_token?: string;
    device_bearer_token?: string;
    device_id?: string | null;
    is_sandbox?: boolean;
    requires_device_pairing?: boolean;
    tenant?: { id: string; slug: string; status: string };
    actor?: { id: string; full_name: string; branch_id: string | null };
  }>(
    "/api/pos/auth/exchange-handoff",
    { method: "POST", body: JSON.stringify(payload) },
    payload.device_id ? { deviceId: payload.device_id, deviceToken: null } : undefined,
  );
}

export function loginStaffToPos(payload: {
  tenant_slug: string;
  staff_id: string;
  credential_mode: "password" | "pos_pin";
  credential: string;
}) {
  return posApiRequest<Record<string, unknown>>("/api/auth/login/staff", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginEmailToPos(payload: { email: string; password: string }) {
  return posApiRequest<Record<string, unknown>>("/api/auth/login/email", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyPosMfa(payload: {
  code: string;
  is_backup_code?: boolean;
  trust_browser_30d?: boolean;
}) {
  return posApiRequest<Record<string, unknown>>("/api/auth/mfa/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function pairHardwareDevice(payload: {
  device_name: string;
  device_fingerprint: string;
  device_public_key: string;
  manager_pin?: string;
  online_pin?: string;
}) {
  return posApiRequest<{ data: PosPairDeviceResultDto; error?: string; message?: string; user_message?: string }>(
    "/api/pos/devices/pair",
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function provisionSandboxDevice() {
  return posApiRequest<{ data: { device: { id: string } }; error?: string; message?: string; user_message?: string }>(
    "/api/pos/devices/sandbox",
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function fetchPosBootstrap(creds: PosCredentials, deviceIdQuery?: string | null) {
  const qs = deviceIdQuery ? `?device_id=${encodeURIComponent(deviceIdQuery)}` : "";
  return posApiRequest<{
    data?: PosBootstrapDto;
    rule_code?: string;
    code?: string;
    user_message?: string;
    error?: string;
    message?: string;
  }>(
    `/api/pos/bootstrap${qs}`,
    { method: "GET" },
    creds,
  );
}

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

export function openPosShiftOnline(
  creds: PosCredentials,
  payload: {
    client_generated_uuid: string;
    opening_cash_float: number;
    is_cover_shift?: boolean;
    cover_shift_reason?: string;
    opened_at?: string;
  },
) {
  return posApiRequest<{ data: PosShiftDto; error?: string; message?: string }>(
    "/api/pos/shifts/open",
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function recordCashMovementOnline(
  creds: PosCredentials,
  shiftId: string,
  payload: { event_type: "CASH_IN" | "CASH_OUT"; amount: number; notes: string; client_generated_uuid?: string },
) {
  return posApiRequest<{ data: Record<string, unknown> }>(
    `/api/pos/shifts/${shiftId}/cash-movement`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function closePosShiftOnline(
  creds: PosCredentials,
  shiftId: string,
  payload: { actual_closing_cash: number; variance_resolution?: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE"; notes?: string },
) {
  return posApiRequest<{ data: PosShiftDto; approval_item_id: string | null; error?: string; message?: string; user_message?: string }>(
    `/api/pos/shifts/${shiftId}/close`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function voidSameShiftOrderOnline(
  creds: PosCredentials,
  orderId: string,
  payload: { manager_pin: string; reason: string; client_generated_uuid?: string },
) {
  return posApiRequest<{ data: Record<string, unknown>; error?: string; message?: string; user_message?: string }>(
    `/api/pos/orders/${orderId}/void`,
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function submitCrossShiftRefundOnline(
  creds: PosCredentials,
  payload: {
    pos_order_id: string;
    refund_method: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
    reason: string;
    lines: Array<{ pos_order_line_id: string; qty: number; return_condition: PosReturnCondition }>;
  },
) {
  return posApiRequest<{ data: PosRefundDto; approval_item_id: string; error?: string; message?: string; user_message?: string }>(
    "/api/pos/refunds",
    { method: "POST", body: JSON.stringify(payload) },
    creds,
  );
}

export function fetchPosOrdersOnline(creds: PosCredentials, params?: { pos_shift_id?: string; search?: string }) {
  const sp = new URLSearchParams();
  if (params?.pos_shift_id) sp.set("pos_shift_id", params.pos_shift_id);
  if (params?.search) sp.set("search", params.search);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return posApiRequest<{ data: PosOrderDto[] }>(`/api/pos/orders${qs}`, { method: "GET" }, creds);
}

export function lookupPosCrmCustomers(creds: PosCredentials, query: string) {
  return posApiRequest<{ data: PosCrmCustomerDto[]; error?: string; user_message?: string }>(
    `/api/pos/crm/customers?q=${encodeURIComponent(query)}`,
    { method: "GET" },
    creds,
  );
}

/** Extracts a user-facing error message from a POS API JSON response payload. */
export function extractPosApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const record = data as Record<string, unknown>;
  const msg = record.user_message ?? record.message ?? record.error;
  return typeof msg === "string" && msg.trim().length > 0 ? msg : fallback;
}

/** Extracts a machine-readable security rule/error code from a POS API JSON response payload. */
export function extractPosApiRuleCode(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const record = data as Record<string, unknown>;
  const code = record.rule_code ?? record.code;
  return typeof code === "string" && code.trim().length > 0 ? code : undefined;
}
