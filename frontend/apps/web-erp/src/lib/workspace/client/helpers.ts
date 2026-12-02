import type { StructuredBlockPayload, WorkspaceContextDto } from "@japra/api-contract";
import { apiRequest, getApiBaseUrl, type ApiResponse } from "@/lib/apiClient";

export function postJson<TResponse = Record<string, unknown>>(
  path: string,
  payload?: unknown,
): Promise<ApiResponse<TResponse>> {
  return apiRequest<TResponse>(
    path,
    payload === undefined ? { method: "POST" } : { method: "POST", body: JSON.stringify(payload) },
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

export function extractApiErrorMessage(data: unknown, fallback: string): string {
  if (isStructuredBlockPayload(data)) {
    return data.user_message;
  }
  if (data && typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim().length > 0) {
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
      try {
        const body = (await response.json()) as { message?: string };
        if (typeof body.message === "string" && body.message.trim().length > 0) {
          message = body.message;
        }
      } catch {
        // fallback message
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
