import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { buildErpCsp, ERP_PERMISSIONS_POLICY, HSTS_HEADER_VALUE } from "./src/lib/security/csp";

const monorepoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../");
const isDev = process.env.NODE_ENV !== "production";
const apiProxyTarget = (
  process.env.API_PROXY_TARGET?.trim() || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: monorepoRoot,
  poweredByHeader: false,
  transpilePackages: [
    "@japra/api-contract",
    "@japra/i18n",
    "@japra/shared",
    "@japra/ui",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: buildErpCsp({ isDev }) },
          { key: "Strict-Transport-Security", value: HSTS_HEADER_VALUE },
          { key: "Permissions-Policy", value: ERP_PERMISSIONS_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/onboarding",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/onboarding/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  // Mengizinkan akses origin dari tunnel (Cloudflare/ngrok) dan IP lokal untuk dev server & HMR
  allowedDevOrigins: [
    "*.trycloudflare.com",
    "*.ngrok-free.app",
    "*.ngrok.io",
    "*.ngrok-free.dev",
    "192.168.*.*",
    "10.*.*.*",
  ],
  async redirects() {
    return [
      {
        source: "/docs/mulai-di-sini",
        destination: "/docs/getting-started",
        permanent: true,
      },
      {
        source: "/docs/kasir-pos",
        destination: "/docs/pos-cashier",
        permanent: true,
      },
      {
        source: "/docs/alur-lintas-role",
        destination: "/docs/cross-role-workflows",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    if (!isDev) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`,
      },
      {
        source: "/sanctum/:path*",
        destination: `${apiProxyTarget}/sanctum/:path*`,
      },
      {
        source: "/broadcasting/:path*",
        destination: `${apiProxyTarget}/broadcasting/:path*`,
      },
    ];
  },
  experimental: {
    agentUpgrade: "security",
    optimizePackageImports: ["lucide-react"],
    ...(isDev
      ? {
          serverActions: {
            allowedOrigins: [
              "*.trycloudflare.com",
              "*.ngrok-free.app",
              "*.ngrok.io",
              "*.ngrok-free.dev",
              "localhost:3000",
            ],
          },
        }
      : {}),
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const hasSentryAuthToken = Boolean(process.env.SENTRY_AUTH_TOKEN?.trim());

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT_ERP || process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: {
    disable: !hasSentryAuthToken,
    delete: true,
  },
});
