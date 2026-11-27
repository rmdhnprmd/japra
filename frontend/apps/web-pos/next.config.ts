import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const apiProxyTarget = (process.env.API_PROXY_TARGET?.trim() || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: [
    "@japra/api-contract",
    "@japra/i18n",
    "@japra/shared",
    "@japra/ui",
  ],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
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
  async rewrites() {
    if (!isDev && process.env.NEXT_PUBLIC_API_PROXY !== "true") return [];
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
  },
  ...(isDev
    ? {
        experimental: {
          serverActions: {
            allowedOrigins: [
              "*.trycloudflare.com",
              "*.ngrok-free.app",
              "*.ngrok.io",
              "*.ngrok-free.dev",
              "localhost:3001",
            ],
          },
        },
      }
    : {}),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

