const CACHE_VERSION = "v7";
const CACHE_NAME = `japra-pos-shell-${CACHE_VERSION}`;
const APP_SHELL_ROUTES = [
  "/pos/register",
  "/pos/held-bills",
  "/pos/orders",
  "/pos/shift",
  "/pos/sync-queue",
  "/login",
];
const STATIC_SHELL_FILES = ["/manifest.webmanifest", "/icon.svg", "/favicon.ico"];
const NETWORK_TIMEOUT_MS = 4500;
const PREFETCH_TIMEOUT_MS = 3000;

function isDevMode() {
  try {
    return new URL(self.location.href).searchParams.get("env") === "dev";
  } catch {
    return false;
  }
}

function extractStaticAssetPaths(text) {
  // Preserve route-group parentheses like /(pos)/ inside asset paths while stopping before unmatched CSS url(...) closing parens.
  const matches = text.match(/\/_next\/static\/(?:[^"'()<>\s\\]|\([^"'()<>\s\\]*\))+/g) || [];
  return Array.from(new Set(matches));
}

async function fetchWithTimeout(input, init = {}, timeoutMs = NETWORK_TIMEOUT_MS) {
  if (typeof AbortController === "undefined") {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function cacheDiscoveredAssetsFromResponse(cache, response) {
  try {
    const ct = response.headers.get("content-type") || "";
    if (!ct.includes("text/html") && !ct.includes("text/x-component") && !ct.includes("javascript")) {
      return;
    }
    const bodyText = await response.text();
    const assetPaths = extractStaticAssetPaths(bodyText);
    await Promise.all(
      assetPaths.map(async (assetPath) => {
        const assetUrl = self.location.origin + assetPath;
        const alreadyCached = await cache.match(new Request(assetUrl), {
          ignoreSearch: true,
          ignoreVary: true,
        });
        if (alreadyCached) return;
        try {
          const res = await fetchWithTimeout(assetUrl, { credentials: "include" }, NETWORK_TIMEOUT_MS);
          if (res.ok) {
            await cachePutSafe(cache, new Request(assetUrl), res);
          }
        } catch {
          // Ignore unreachable static asset
        }
      }),
    );
  } catch {
    // Ignore parse errors on non-text bodies
  }
}

function isSegmentPrefetchRequest(request) {
  return (
    request.headers.has("Next-Router-Segment-Prefetch") ||
    request.headers.get("Next-Router-Prefetch") === "1"
  );
}

function isRscRequest(request, url) {
  return request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.ico"
  );
}

function shouldSkipPath(pathname) {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/sanctum/") ||
    pathname.startsWith("/_next/webpack-hmr") ||
    pathname.startsWith("/__nextjs") ||
    pathname === "/sw.js"
  );
}

async function toNonRedirectedResponse(response) {
  if (!response.redirected) return response;
  const body = await response.clone().arrayBuffer();
  const headers = new Headers(response.headers);
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function cachePutSafe(cache, request, response) {
  if (!response || !response.ok) return;
  const clean = await toNonRedirectedResponse(response);
  await cache.put(request, clean);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const staticAssets = new Set(STATIC_SHELL_FILES);

      await Promise.all(
        APP_SHELL_ROUTES.map(async (path) => {
          const fullUrl = self.location.origin + path;
          try {
            const response = await fetchWithTimeout(fullUrl, { credentials: "include", cache: "reload" }, NETWORK_TIMEOUT_MS);
            if (response.ok) {
              await cachePutSafe(cache, new Request(fullUrl), response.clone());
              const ct = response.headers.get("content-type") || "";
              if (ct.includes("text/html")) {
                const html = await response.text();
                for (const assetPath of extractStaticAssetPaths(html)) {
                  staticAssets.add(assetPath);
                }
              }
            }
          } catch {
            // Skip unreachable shell entry during background SW install
          }

          try {
            const rscResponse = await fetchWithTimeout(
              fullUrl,
              {
                credentials: "include",
                headers: { RSC: "1" },
              },
              NETWORK_TIMEOUT_MS,
            );
            if (rscResponse.ok) {
              await cachePutSafe(cache, new Request(self.location.origin + "/__rsc" + path), rscResponse.clone());
              const rscText = await rscResponse.text();
              for (const assetPath of extractStaticAssetPaths(rscText)) {
                staticAssets.add(assetPath);
              }
            }
          } catch {
            // Skip unreachable RSC payload during background SW install
          }
        }),
      );

      await Promise.all(
        Array.from(staticAssets).map(async (assetPath) => {
          try {
            const res = await fetchWithTimeout(
              self.location.origin + assetPath,
              { credentials: "include" },
              NETWORK_TIMEOUT_MS,
            );
            if (res.ok) {
              await cachePutSafe(cache, new Request(self.location.origin + assetPath), res);
            }
          } catch {
            // Ignore unreachable static asset
          }
        }),
      );
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

async function matchNavigationFallback(url, request) {
  const cache = await caches.open(CACHE_NAME);
  const normalizedPath = url.pathname === "/" ? "/pos/register" : url.pathname;
  const cached =
    (await cache.match(new Request(url.origin + normalizedPath), { ignoreVary: true })) ||
    (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ||
    (await cache.match(new Request(url.origin + "/pos/register"), { ignoreVary: true }));
  return cached ? toNonRedirectedResponse(cached) : Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || shouldSkipPath(url.pathname)) {
    return;
  }

  if (request.mode === "navigate") {
    const targetPath = url.pathname === "/" ? "/pos/register" : url.pathname;
    const navCacheReq = new Request(url.origin + targetPath);
    event.respondWith(
      fetchWithTimeout(request, {}, NETWORK_TIMEOUT_MS)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cachePutSafe(cache, navCacheReq, response.clone());
            event.waitUntil(cacheDiscoveredAssetsFromResponse(cache, response.clone()));
            return response;
          }
          if (!isDevMode() && response.status >= 500) {
            return matchNavigationFallback(url, request);
          }
          return response;
        })
        .catch(() => matchNavigationFallback(url, request)),
    );
    return;
  }

  // Never serve or overwrite full RSC cache for Next.js 16 segment-prefetch requests (prevents infinite retry storms offline).
  if (isSegmentPrefetchRequest(request)) {
    event.respondWith(fetchWithTimeout(request, {}, PREFETCH_TIMEOUT_MS).catch(() => Response.error()));
    return;
  }

  if (isRscRequest(request, url)) {
    const rscCacheReq = new Request(url.origin + "/__rsc" + url.pathname);
    event.respondWith(
      fetchWithTimeout(request, {}, NETWORK_TIMEOUT_MS)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cachePutSafe(cache, rscCacheReq, response.clone());
            event.waitUntil(cacheDiscoveredAssetsFromResponse(cache, response.clone()));
            return response;
          }
          if (!isDevMode() && response.status >= 500) {
            const cache = await caches.open(CACHE_NAME);
            const cached = await cache.match(rscCacheReq, { ignoreVary: true });
            return cached || response;
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(rscCacheReq, { ignoreVary: true });
          return cached || Response.error();
        }),
    );
    return;
  }

  if (isDevMode()) {
    event.respondWith(
      fetchWithTimeout(request, {}, NETWORK_TIMEOUT_MS)
        .then(async (response) => {
          if (response.ok && isStaticAsset(url)) {
            const cache = await caches.open(CACHE_NAME);
            await cachePutSafe(cache, request, response.clone());
            return response;
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
          return cached || Response.error();
        }),
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (cached) return cached;
      try {
        const response = await fetchWithTimeout(request, {}, NETWORK_TIMEOUT_MS);
        if (response.ok && isStaticAsset(url)) {
          await cachePutSafe(cache, request, response.clone());
        }
        return response;
      } catch {
        return Response.error();
      }
    }),
  );
});
