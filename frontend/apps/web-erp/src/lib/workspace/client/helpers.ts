import type { StructuredBlockPayload, WorkspaceContextDto } from "@japra/api-contract";
import { apiRequest, getApiBaseUrl, type ApiResponse } from "@/lib/apiClient";

const RAW_SERVER_ERROR_PATTERN =
  /\b(SQLSTATE\[|PDOException|QueryException|Illuminate\\|Symfony\\Component\\)/i;

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function postJson<TResponse = Record<string, unknown>>(
  path: string,
  payload?: unknown,
  init?: Omit<RequestInit, "method" | "body">,
): Promise<ApiResponse<TResponse>> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  return apiRequest<TResponse>(
    path,
    payload === undefined
      ? { ...init, method: "POST", headers }
      : { ...init, method: "POST", headers, body: JSON.stringify(payload) },
  );
}

export function patchJson<TResponse = Record<string, unknown>>(
  path: string,
  payload: unknown,
): Promise<ApiResponse<TResponse>> {
  return apiRequest<TResponse>(path, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteJson<TResponse = Record<string, unknown>>(
  path: string,
): Promise<ApiResponse<TResponse>> {
  return apiRequest<TResponse>(path, {
    method: "DELETE",
  });
}

export function buildQueryString(params: Record<string, string | number | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "" && value !== 0) {
      qs.set(key, String(value));
    }
  }
  const serialized = qs.toString();
  return serialized ? `?${serialized}` : "";
}

export function isStructuredBlockPayload(data: unknown): data is StructuredBlockPayload {
  if (!data || typeof data !== "object") {
    return false;
  }
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.rule_code === "string" &&
    typeof obj.response_category === "string" &&
    typeof obj.user_message === "string" &&
    typeof obj.override_policy === "object"
  );
}

export function extractApiErrorMessage(
  data: unknown,
  fallback: string,
  status?: number,
): string {
  if (typeof status === "number" && status >= 500) {
    return fallback;
  }
  if (isStructuredBlockPayload(data)) {
    return data.user_message;
  }
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.exception === "string" || Array.isArray(obj.trace)) {
      return fallback;
    }
    if (typeof obj.message === "string" && obj.message.trim().length > 0) {
      if (RAW_SERVER_ERROR_PATTERN.test(obj.message)) {
        return fallback;
      }
      return obj.message;
    }
    if (obj.errors && typeof obj.errors === "object") {
      const firstValue = Object.values(obj.errors as Record<string, unknown>)[0];
      if (Array.isArray(firstValue) && typeof firstValue[0] === "string") {
        return firstValue[0];
      }
    }
  }
  return fallback;
}

export async function fetchWorkspaceContext(): Promise<ApiResponse<WorkspaceContextDto>> {
  return apiRequest<WorkspaceContextDto>("/api/auth/me", { method: "GET" });
}

export async function logoutWorkspaceSession(): Promise<ApiResponse<{ status: string }>> {
  return postJson<{ status: string }>("/api/auth/logout");
}

export type PdfBlobResult =
  | { ok: true; blob: Blob }
  | { ok: false; error: string };

export async function fetchPdfBlob(
  path: string,
  fallbackError: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  const url = `${getApiBaseUrl()}${path}`;
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/pdf, application/json" },
      credentials: "include",
      cache: "no-store",
      signal,
    });

    if (!response.ok) {
      let message = fallbackError;
      if (response.status < 500) {
        try {
          const body: unknown = await response.json();
          message = extractApiErrorMessage(body, fallbackError, response.status);
        } catch {
          // fallback message
        }
      }
      return { ok: false, error: message };
    }

    const blob = await response.blob();
    return {
      ok: true,
      blob: blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" }),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : fallbackError,
    };
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function downloadPdfBlobFile(
  path: string,
  filename: string,
  fallbackError: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetchPdfBlob(path, fallbackError);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  triggerBlobDownload(res.blob, filename);
  return { ok: true };
}
