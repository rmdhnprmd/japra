export const REDACTED_VALUE = "[REDACTED]";

const MAX_SCRUB_DEPTH = 10;

const SENSITIVE_KEY_FRAGMENTS = [
  "nik",
  "npwp",
  "ktp",
  "no_ktp",
  "nomor_ktp",
  "no_npwp",
  "tax_id",
  "identity_number",
  "password",
  "passcode",
  "pin",
  "pos_pin",
  "online_pin",
  "otp",
  "totp",
  "mfa_secret",
  "recovery_code",
  "secret",
  "private_key",
  "api_key",
  "apikey",
  "authorization",
  "dpop",
  "csrf",
  "xsrf",
  "cookie",
  "set_cookie",
  "callback_token",
  "access_token",
  "refresh_token",
  "id_token",
  "bearer",
  "handoff_code",
  "ticket",
  "salary",
  "gaji",
  "take_home_pay",
  "net_pay",
  "gross_pay",
  "payroll",
  "allowance",
  "tunjangan",
  "bonus",
  "thr",
  "bpjs",
  "pph21",
  "bank_account",
  "account_number",
  "no_rekening",
  "rekening",
] as const;

const SAFE_KEYS = new Set([
  "request_id",
  "tenant_id",
  "branch_id",
  "user_id",
  "actor_id",
  "device_id",
  "batch_id",
  "event_id",
  "surface",
  "app",
  "digest",
]);

export function isSensitiveObservabilityKey(key: string): boolean {
  const normalized = key.trim().toLowerCase().replace(/[-\s]+/g, "_");
  if (!normalized || SAFE_KEYS.has(normalized)) {
    return false;
  }

  if (
    normalized.endsWith("_token") ||
    normalized.endsWith("_secret") ||
    normalized.endsWith("_password") ||
    normalized.endsWith("_pin") ||
    normalized.endsWith("_salary") ||
    normalized.endsWith("_gaji")
  ) {
    return true;
  }

  return SENSITIVE_KEY_FRAGMENTS.some((fragment) => normalized.includes(fragment));
}

export function scrubSensitiveString(input: string): string {
  if (!input) {
    return "";
  }

  return input
    .replace(/\b(Bearer|DPoP)\s+[A-Za-z0-9\-._~+/=]{8,}/gi, `$1 ${REDACTED_VALUE}`)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/g, "[REDACTED_JWT]")
    .replace(
      /\b(japra_(?:erp|admin|pos)_session|XSRF-TOKEN|laravel_session|session_id)=([^;\s]+)/gi,
      `$1=${REDACTED_VALUE}`,
    )
    .replace(
      /\b(nik|npwp|ktp|no_ktp|password|password_hash|pin|pos_pin|online_pin|token|csrf_token|_token|x-csrf-token|x-xsrf-token|x-callback-token|dpop|x-dpop|secret|secret_key|api_key|apikey|authorization|callback_token|cookie|gaji|gaji_pokok|salary|base_salary|take_home_pay)\s*([=:])\s*([^\s&;,\[\]}"']+)/gi,
      `$1$2${REDACTED_VALUE}`,
    )
    .replace(
      /"(nik|npwp|ktp|no_ktp|password|password_hash|pin|pos_pin|online_pin|token|csrf_token|_token|dpop|secret|secret_key|api_key|authorization|callback_token|cookie|gaji|gaji_pokok|salary|base_salary|take_home_pay|payroll)"\s*:\s*"([^"]*)"/gi,
      `"$1":"${REDACTED_VALUE}"`,
    )
    .replace(/\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g, "[REDACTED_NPWP]");
}

export function scrubSensitiveValue(value: unknown, depth = 0): unknown {
  if (depth >= MAX_SCRUB_DEPTH) {
    return REDACTED_VALUE;
  }

  if (typeof value === "string") {
    return scrubSensitiveString(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitiveValue(item, depth + 1));
  }

  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const scrubbed: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(record)) {
      scrubbed[key] = isSensitiveObservabilityKey(key)
        ? REDACTED_VALUE
        : scrubSensitiveValue(entry, depth + 1);
    }
    return scrubbed;
  }

  return value;
}

export interface ScrubbableSentryEvent {
  message?: string;
  user?: {
    id?: string | number | null;
    email?: string | null;
    username?: string | null;
    ip_address?: string | null;
    [key: string]: unknown;
  };
  request?: {
    headers?: Record<string, unknown>;
    cookies?: Record<string, unknown> | string;
    query_string?: string | Record<string, unknown> | Array<[string, string]>;
    data?: unknown;
    [key: string]: unknown;
  };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  exception?: {
    values?: Array<{
      value?: string;
      [key: string]: unknown;
    }>;
  };
  breadcrumbs?: Array<{
    message?: string;
    data?: Record<string, unknown>;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export function scrubSentryEvent<T extends object>(event: T): T {
  const next: ScrubbableSentryEvent = { ...(event as ScrubbableSentryEvent) };

  if (next.user && typeof next.user === "object") {
    const cleanUser: Record<string, unknown> = {};
    if (next.user.id !== undefined) {
      cleanUser.id = next.user.id;
    }
    next.user = cleanUser as ScrubbableSentryEvent["user"];
  }

  if (next.request && typeof next.request === "object") {
    const req = { ...next.request };
    if (req.headers && typeof req.headers === "object") {
      req.headers = scrubSensitiveValue(req.headers) as Record<string, unknown>;
    }
    if (req.cookies !== undefined) {
      req.cookies =
        req.cookies && typeof req.cookies === "object"
          ? Object.fromEntries(Object.keys(req.cookies).map((k) => [k, REDACTED_VALUE]))
          : REDACTED_VALUE;
    }
    if (typeof req.query_string === "string") {
      req.query_string = scrubSensitiveString(req.query_string);
    } else if (req.query_string !== undefined) {
      req.query_string = scrubSensitiveValue(req.query_string) as typeof req.query_string;
    }
    if (req.data !== undefined) {
      req.data = scrubSensitiveValue(req.data);
    }
    next.request = req;
  }

  if (next.extra && typeof next.extra === "object") {
    next.extra = scrubSensitiveValue(next.extra) as Record<string, unknown>;
  }

  if (next.contexts && typeof next.contexts === "object") {
    next.contexts = scrubSensitiveValue(next.contexts) as Record<string, unknown>;
  }

  if (next.tags && typeof next.tags === "object") {
    const cleanTags: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(next.tags)) {
      cleanTags[key] = isSensitiveObservabilityKey(key)
        ? REDACTED_VALUE
        : typeof val === "string"
          ? scrubSensitiveString(val)
          : val;
    }
    next.tags = cleanTags;
  }

  if (typeof next.message === "string") {
    next.message = scrubSensitiveString(next.message);
  }

  if (next.exception?.values && Array.isArray(next.exception.values)) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((item) => ({
        ...item,
        ...(typeof item.value === "string" ? { value: scrubSensitiveString(item.value) } : {}),
      })),
    };
  }

  if (Array.isArray(next.breadcrumbs)) {
    next.breadcrumbs = next.breadcrumbs.map((crumb) => ({
      ...crumb,
      ...(typeof crumb.message === "string" ? { message: scrubSensitiveString(crumb.message) } : {}),
      ...(crumb.data && typeof crumb.data === "object"
        ? { data: scrubSensitiveValue(crumb.data) as Record<string, unknown> }
        : {}),
    }));
  }

  return next as T;
}

export const JAPRA_SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as [],
  urlQueryParams: false,
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
} as const;

export function resolveSentryDsnOrigin(rawDsn?: string): string | null {
  const trimmed = rawDsn?.trim();
  if (!trimmed) {
    return null;
  }

  const match = /^(https?:\/\/[^/?#]+)/i.exec(trimmed);
  if (!match?.[1]) {
    return null;
  }

  // Strip userinfo (public key in Sentry DSN like https://<key>@o123.ingest.sentry.io)
  return match[1].replace(/^(https?:\/\/)[^@]+@/i, "$1");
}
