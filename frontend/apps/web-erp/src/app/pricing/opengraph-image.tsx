import { renderJapraOgImage } from "@/lib/og-image";

export const alt = "Pricing — Plans That Scale With Your Branches | JapraERP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function PricingOpenGraphImage() {
  return renderJapraOgImage("pricing");
}
