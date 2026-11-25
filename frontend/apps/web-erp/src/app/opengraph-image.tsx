import { renderJapraOgImage } from "@/lib/og-image";

export const alt = "JapraERP — One Unified Ledger for Multi-Branch Operations";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return renderJapraOgImage();
}

