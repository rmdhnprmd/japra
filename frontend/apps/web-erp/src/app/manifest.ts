import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JapraERP — Multi-Branch ERP & POS",
    short_name: "JapraERP",
    description:
      "Multi-branch cloud ERP & POS by PT Japra Solusi Teknologi with sub-10ms checkout, 72-hour offline continuity, and automated double-entry ledger.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f3fb",
    theme_color: "#4a36d4",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}

