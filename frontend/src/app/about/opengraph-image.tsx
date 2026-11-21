import { renderJapraOgImage } from "@/lib/og-image";

export const alt = "About Us — Building the Operating System for Multi-Branch Business | JapraERP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function AboutOpenGraphImage() {
  return renderJapraOgImage("about");
}
