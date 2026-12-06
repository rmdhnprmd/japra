/**
 * Shared credentialed HTTP client for communicating with the JapraERP Laravel 13 API.
 * Always includes Host-Only session cookies (`japra_erp_session` / `japra_admin_session`).
 */

import { resolveApiBaseUrl } from "@japra/shared";

const DEFAULT_API_BASE = "http://localhost:8000";

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl({
    configuredUrl: process.env.NEXT_PUBLIC_API_URL,
    useProxy: process.env.NEXT_PUBLIC_API_PROXY === "true",
    fallbackUrl: DEFAULT_API_BASE,
  });
}

export interface ApiResponse<TData = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: TData;
}

export async function apiRequest<TData = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResponse<TData>> {
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: {
        error: "NETWORK_ERROR",
        message: error instanceof Error ? error.message : "Network request failed.",
      } as TData,
    };
  }

  let data: unknown = {};
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = {};
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    data: data as TData,
  };
}

