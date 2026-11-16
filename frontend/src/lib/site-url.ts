import { cache } from "react";
import { headers } from "next/headers";

const FALLBACK_SITE_URL = "https://japra.com";

/**
 * Resolves the active site origin (deduplicated per request via React.cache):
 * 1. Explicit `NEXT_PUBLIC_SITE_URL` or Vercel deployment URL env vars (keeps `/` statically prerenderable)
 * 2. Incoming request headers in development (e.g. local ngrok tunnels)
 * 3. Production fallback (`https://japra.com`)
 */
export const getSiteUrl = cache(async (): Promise<string> => {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const vercelUrl =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  if (process.env.NODE_ENV === "development") {
    try {
      const h = await headers();
      const rawHost = h.get("x-forwarded-host") ?? h.get("host");
      if (rawHost) {
        const host = rawHost.split(",")[0].trim();
        const rawProto = h.get("x-forwarded-proto");
        const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
        const proto = rawProto ? rawProto.split(",")[0].trim() : isLocal ? "http" : "https";
        return `${proto}://${host}`;
      }
    } catch {
      // Outside request context (e.g. static generation)
    }
  }

  return FALLBACK_SITE_URL;
});
