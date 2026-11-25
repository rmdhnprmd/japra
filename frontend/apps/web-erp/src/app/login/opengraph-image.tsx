import { renderJapraOgImage } from "@/lib/og-image";

export const alt = "Sign In to Workspace | JapraERP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function LoginOpenGraphImage() {
  return renderJapraOgImage("login");
}

