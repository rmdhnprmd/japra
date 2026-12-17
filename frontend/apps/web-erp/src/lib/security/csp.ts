import { resolveSentryDsnOrigin } from "@japra/shared/observability";

export const THEME_BOOT_SCRIPT = `
(function(){try{
  var el=document.documentElement;
  var p=window.location.pathname;
  var isPublicOrAuth=p==='/'||p==='/about'||p==='/pricing'||p.indexOf('/docs')===0||p.indexOf('/login')===0||p.indexOf('/reset-password')===0||p.indexOf('/signup')===0||p.indexOf('/onboarding')===0||p.indexOf('/admin')===0;
  var stored=null;
  try{stored=window.localStorage.getItem('japra:erp:theme');}catch(_){}
  var nextTheme=(!isPublicOrAuth&&stored==='light')?'light':'dark';
  el.classList.remove('light','dark');
  el.classList.add(nextTheme);
  var h=window.location.hash;
  var prefersReduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var navEntry=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];
  var navType=navEntry?navEntry.type:'navigate';
  var savedRaw=null;
  try{savedRaw=window.sessionStorage.getItem('japra:landing:scrollY');}catch(_){}
  var savedY=savedRaw!==null?Number(savedRaw):0;
  var isRestoreNav=navType==='reload'||navType==='back_forward';
  var shouldRestore=window.location.pathname==='/'&&(!h||h==='#top')&&!prefersReduce&&isRestoreNav&&Number.isFinite(savedY)&&savedY>=48;
  if(shouldRestore){
    if('scrollRestoration' in history){history.scrollRestoration='manual';}
    window.__japraRestoreScrollY=savedY;
    el.setAttribute('data-intro-state','done');
    el.setAttribute('data-scroll-restoring','1');
    setTimeout(function(){
      if(el.getAttribute('data-scroll-restoring')==='1'){
        el.removeAttribute('data-scroll-restoring');
        if('scrollRestoration' in history){history.scrollRestoration='auto';}
      }
    },1800);
  }else{
    if('scrollRestoration' in history){history.scrollRestoration='auto';}
    if(window.location.pathname==='/'&&(!h||h==='#top')&&!prefersReduce&&window.scrollY<48){
      el.setAttribute('data-intro-state','pending');
      setTimeout(function(){if(el.getAttribute('data-intro-state')==='pending'){el.setAttribute('data-intro-timed-out','1');el.setAttribute('data-intro-state','done');}},7000);
    }else{
      el.setAttribute('data-intro-state','done');
    }
  }
}catch(e){}})();
`;

export const THEME_BOOT_SCRIPT_HASH =
  "'sha256-1H2BtUAvhX2q5UdpupVmcSxI8qAKxpcUUVkJbKOmZhU='";

export const ERP_PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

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

export function buildErpCsp(options: { nonce?: string; isDev: boolean }): string {
  const { isDev } = options;
  const connectSources = [
    "'self'",
    ...resolveConfiguredApiOrigins(),
    ...resolveConfiguredSentryOrigins(),
    "https://challenges.cloudflare.com",
    "ws:",
    "wss:",
    ...(isDev ? ["http://localhost:8000", "http://127.0.0.1:8000"] : []),
  ];

  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    "https://challenges.cloudflare.com",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://api.fontshare.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' https://cdn.fontshare.com https://api.fontshare.com data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];

  return directives.join("; ");
}

export function buildErpStrictNonceReportOnlyCsp(options: {
  nonce: string;
  isDev: boolean;
}): string {
  const { nonce, isDev } = options;
  const connectSources = [
    "'self'",
    ...resolveConfiguredApiOrigins(),
    ...resolveConfiguredSentryOrigins(),
    "https://challenges.cloudflare.com",
    "ws:",
    "wss:",
    ...(isDev ? ["http://localhost:8000", "http://127.0.0.1:8000"] : []),
  ];

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${THEME_BOOT_SCRIPT_HASH} 'strict-dynamic' https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline' https://api.fontshare.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' https://cdn.fontshare.com https://api.fontshare.com data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ];

  return directives.join("; ");
}

export function buildErpSecurityHeaders(options: {
  nonce?: string;
  isDev: boolean;
}): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildErpCsp(options),
    "Strict-Transport-Security": HSTS_HEADER_VALUE,
    "Permissions-Policy": ERP_PERMISSIONS_POLICY,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };

  if (options.nonce) {
    headers["Content-Security-Policy-Report-Only"] =
      buildErpStrictNonceReportOnlyCsp({
        nonce: options.nonce,
        isDev: options.isDev,
      });
  }

  return headers;
}
