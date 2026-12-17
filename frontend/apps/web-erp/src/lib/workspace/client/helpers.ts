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

export function postFormData<TResponse = Record<string, unknown>>(
  path: string,
  form: FormData,
  init?: Omit<RequestInit, "method" | "body">,
): Promise<ApiResponse<TResponse>> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  return apiRequest<TResponse>(path, { ...init, method: "POST", headers, body: form });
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

export function putJson<TResponse = Record<string, unknown>>(
  path: string,
  payload: unknown,
  init?: Omit<RequestInit, "method" | "body">,
): Promise<ApiResponse<TResponse>> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  return apiRequest<TResponse>(path, {
    ...init,
    method: "PUT",
    headers,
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

export type BinaryBlobResult =
  | { ok: true; blob: Blob }
  | { ok: false; error: string };

export type PdfBlobResult = BinaryBlobResult;
export type CsvBlobResult = BinaryBlobResult;

async function fetchBinaryBlob(
  path: string,
  acceptHeader: string,
  mimeType: string,
  fallbackError: string,
  signal?: AbortSignal,
): Promise<BinaryBlobResult> {
  const url = `${getApiBaseUrl()}${path}`;
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: acceptHeader },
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
      blob: blob.type === mimeType ? blob : new Blob([blob], { type: mimeType }),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : fallbackError,
    };
  }
}

export function fetchPdfBlob(
  path: string,
  fallbackError: string,
  signal?: AbortSignal,
): Promise<PdfBlobResult> {
  return fetchBinaryBlob(
    path,
    "application/pdf, application/json",
    "application/pdf",
    fallbackError,
    signal,
  );
}

export function fetchCsvBlob(
  path: string,
  fallbackError: string,
  signal?: AbortSignal,
): Promise<CsvBlobResult> {
  return fetchBinaryBlob(
    path,
    "text/csv, application/json",
    "text/csv;charset=utf-8",
    fallbackError,
    signal,
  );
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

export async function downloadCsvBlobFile(
  path: string,
  filename: string,
  fallbackError: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetchCsvBlob(path, fallbackError);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  triggerBlobDownload(res.blob, filename);
  return { ok: true };
}

function resolveAttachmentExtension(contentType: string): string {
  const normalized = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (normalized === "application/pdf") return "pdf";
  if (normalized === "image/jpeg" || normalized === "image/jpg") return "jpg";
  if (normalized === "image/png") return "png";
  if (normalized === "image/webp") return "webp";
  return "";
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utfMatch = header.match(/filename\*\s*=\s*UTF-8''([^;\n]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ""));
    } catch {
      return utfMatch[1].trim();
    }
  }
  const plainMatch = header.match(/filename\s*=\s*"?([^";\n]+)"?/i);
  return plainMatch?.[1] ? plainMatch[1].trim() : null;
}

export async function downloadAttachmentBlobFile(
  path: string,
  fallbackBaseName: string,
  fallbackError: string,
): Promise<{ ok: boolean; error?: string }> {
  const url = `${getApiBaseUrl()}${path}`;
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/pdf, image/*, application/octet-stream, application/json" },
      credentials: "include",
      cache: "no-store",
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
    const contentDisposition = response.headers.get("content-disposition");
    const contentType = response.headers.get("content-type") ?? blob.type ?? "";
    const parsedName = parseContentDispositionFilename(contentDisposition);
    const ext = resolveAttachmentExtension(contentType);
    const safeBase = fallbackBaseName.replace(/[^A-Za-z0-9._-]/g, "-") || "payment-proof";
    const resolvedFilename = parsedName || (ext ? `${safeBase}.${ext}` : safeBase);

    triggerBlobDownload(blob, resolvedFilename);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : fallbackError,
    };
  }
}
