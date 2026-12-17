import type { Metadata } from "next";
import { ResetPasswordWorkspace } from "@/components/auth/reset-password/ResetPasswordWorkspace";

export const metadata: Metadata = {
  title: "Reset Password | JapraERP",
  description: "Set a new password for your JapraERP workspace account.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ResetPasswordPage() {
  return <ResetPasswordWorkspace />;
}
