import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JapraERP POS — Terminal Kasir Offline",
    short_name: "JapraPOS",
    description: "Aplikasi Kasir Offline-First JapraERP dengan DPoP Device Binding & Sync Engine.",
    start_url: "/pos/register",
    scope: "/",
    display: "standalone",
    background_color: "#0b0f14",
    theme_color: "#0b0f14",
    orientation: "any",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
