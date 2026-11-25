import { renderJapraOgImage } from "@/lib/og-image";

export const alt = "Start 14-Day Free Trial | JapraERP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function SignupOpenGraphImage() {
  return renderJapraOgImage("signup");
}

