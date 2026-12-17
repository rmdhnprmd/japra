import {
  ensureCsrfToken,
  fetchCsrfCookie,
  generateUuidV7,
  isMutatingHttpMethod,
  resolveApiBaseUrl,
} from "@japra/shared";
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
  const apiBaseUrl = getPosApiBaseUrl();
  const url = `${apiBaseUrl}${cleanPath}`;
  const method = (init.method ?? "GET").toUpperCase();

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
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

  const requiresCsrf = isMutatingHttpMethod(method) && !headers.has("Authorization");
  if (requiresCsrf && !headers.has("X-XSRF-TOKEN")) {
    const xsrfToken = await ensureCsrfToken(apiBaseUrl);
    if (xsrfToken) {
      headers.set("X-XSRF-TOKEN", xsrfToken);
    }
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

  const dispatch = (): Promise<Response> =>
    fetch(url, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
      ...(controller ? { signal: controller.signal } : {}),
    });

  try {
    let res = await dispatch();
    if (res.status === 419 && requiresCsrf) {
      const refreshedToken = await fetchCsrfCookie(apiBaseUrl);
      if (refreshedToken) {
        headers.set("X-XSRF-TOKEN", refreshedToken);
        res = await dispatch();
      }
    }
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
