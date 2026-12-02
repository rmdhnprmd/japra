import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PlatformShell } from "@/components/platform/PlatformShell";

export const metadata: Metadata = {
  title: "Japra Platform Console",
  robots: { index: false, follow: false },
};

export default function PlatformConsoleLayout({ children }: { children: ReactNode }) {
  return <PlatformShell>{children}</PlatformShell>;
}
