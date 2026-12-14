import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const apiProxyTarget = (
  process.env.API_PROXY_TARGET?.trim() || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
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
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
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
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxyTarget}/api/:path*`,
      },
    ];
    // if (!isDev) return [];
    // return [
    // {
    //   source: "/api/:path*",
    //   destination: `${apiProxyTarget}/api/:path*`,
    // },
    // ];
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

export default nextConfig;
