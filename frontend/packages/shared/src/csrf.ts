const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const inflightCsrfFetches = new Map<string, Promise<string | null>>();

type GlobalBrowserEnv = {
  document?: { cookie?: string };
  fetch?: (
    input: string,
    init?: {
      method?: string;
      headers?: Record<string, string>;
      credentials?: "include" | "same-origin" | "omit";
      cache?: "no-store" | "default";
    },
  ) => Promise<unknown>;
};

function getGlobalBrowserEnv(): GlobalBrowserEnv {
  return globalThis as unknown as GlobalBrowserEnv;
}

export function isMutatingHttpMethod(method?: string): boolean {
  return MUTATING_METHODS.has((method ?? "GET").toUpperCase());
}

/**
 * Reads the Laravel/Sanctum XSRF-TOKEN cookie value decoded for X-XSRF-TOKEN header usage.
 */
export function readXsrfTokenCookie(): string | null {
  const doc = getGlobalBrowserEnv().document;
  if (!doc || typeof doc.cookie !== "string") {
    return null;
  }

  const cookies = doc.cookie.split(";");
  for (const rawEntry of cookies) {
    const trimmed = rawEntry.trim();
    if (!trimmed.startsWith("XSRF-TOKEN=")) {
      continue;
    }

    const rawValue = trimmed.slice("XSRF-TOKEN=".length);
    if (!rawValue) {
      return null;
    }

    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

/**
 * Requests `/sanctum/csrf-cookie` with deduplicated concurrency per API base URL.
 */
export async function fetchCsrfCookie(apiBaseUrl: string): Promise<string | null> {
  const fetchFn = getGlobalBrowserEnv().fetch;
  if (typeof fetchFn !== "function") {
    return null;
  }

  const normalizedBase = apiBaseUrl.replace(/\/+$/, "");
  const existing = inflightCsrfFetches.get(normalizedBase);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<string | null> => {
    try {
      await fetchFn(`${normalizedBase}/sanctum/csrf-cookie`, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      // Ignore transient network errors; caller will still inspect cookie or surface network status
    }

    return readXsrfTokenCookie();
  })().finally(() => {
    inflightCsrfFetches.delete(normalizedBase);
  });

  inflightCsrfFetches.set(normalizedBase, requestPromise);

  return requestPromise;
}

/**
 * Ensures an XSRF token cookie is present before issuing credentialed mutating requests.
 */
export async function ensureCsrfToken(apiBaseUrl: string): Promise<string | null> {
  const existing = readXsrfTokenCookie();
  if (existing) {
    return existing;
  }

  return fetchCsrfCookie(apiBaseUrl);
}
