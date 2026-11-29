import type { Metadata } from "next";
import { PlatformAdminLoginWorkspace } from "@/components/auth/platform-admin/PlatformAdminLoginWorkspace";

export const metadata: Metadata = {
  title: "Platform Super Admin Sign In",
  description: "Isolated internal login console for PT Japra Solusi Teknologi platform operators.",
  robots: { index: false, follow: false },
};

export default function PlatformAdminLoginPage() {
  return <PlatformAdminLoginWorkspace />;
}

