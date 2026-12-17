import { resolveSentryDsnOrigin } from "@japra/shared/observability";

export const POS_THEME_BOOT_SCRIPT = `
(function(){try{
  var el=document.documentElement;
  var stored=window.localStorage.getItem('japra:pos:theme');
  var next=(stored==='light'||stored==='dark')?stored:'light';
  el.classList.remove('light','dark');
  el.classList.add(next);
}catch(_){}})();
`;

export const POS_THEME_BOOT_SCRIPT_HASH =
  "'sha256-h/48JBCJbQYjaNCvVyUoEKKosfF4PAF+6+SNVw6tj2I='";

export const POS_PERMISSIONS_POLICY =
  "camera=(self), microphone=(), geolocation=(), payment=(), usb=(self)";

export const HSTS_HEADER_VALUE =
  "max-age=63072000; includeSubDomains; preload";

function resolveConfiguredApiOrigins(): string[] {
  const origins = new Set<string>();
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (raw) {
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // Ignore invalid relative/dev URLs
    }
  }
  return Array.from(origins);
}

function resolveConfiguredSentryOrigins(): string[] {
  const origins = new Set<string>();
  const publicOrigin = resolveSentryDsnOrigin(process.env.NEXT_PUBLIC_SENTRY_DSN);
  if (publicOrigin) {
    origins.add(publicOrigin);
  }
  origins.add("https://*.ingest.sentry.io");
  origins.add("https://*.ingest.us.sentry.io");
  origins.add("https://*.ingest.de.sentry.io");
  return Array.from(origins);
}

export function buildPosCsp(options: { nonce?: string; isDev: boolean }): string {
  const { isDev } = options;
  const connectSources = [
    "'self'",
    ...resolveConfiguredApiOrigins(),
    ...resolveConfiguredSentryOrigins(),
    "ws:",
    "wss:",
    ...(isDev ? ["http://localhost:8000", "http://127.0.0.1:8000"] : []),
  ];

  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];

  return directives.join("; ");
}

export function buildPosStrictNonceReportOnlyCsp(options: {
  nonce: string;
  isDev: boolean;
}): string {
  const { nonce, isDev } = options;
  const connectSources = [
    "'self'",
    ...resolveConfiguredApiOrigins(),
    ...resolveConfiguredSentryOrigins(),
    "ws:",
    "wss:",
    ...(isDev ? ["http://localhost:8000", "http://127.0.0.1:8000"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${POS_THEME_BOOT_SCRIPT_HASH} 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'none'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ];

  return directives.join("; ");
}

export function buildPosSecurityHeaders(options: {
  nonce?: string;
  isDev: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildPosCsp(options),
    "Strict-Transport-Security": HSTS_HEADER_VALUE,
    "Permissions-Policy": POS_PERMISSIONS_POLICY,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };

  if (options.nonce) {
    headers["Content-Security-Policy-Report-Only"] =
      buildPosStrictNonceReportOnlyCsp({
        nonce: options.nonce,
        isDev: options.isDev,
      });
  }

  return headers;
}
