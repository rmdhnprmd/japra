import { PosSessionProvider } from "@/lib/pos/PosSessionContext";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JapraERP POS — Terminal Kasir Offline-First",
  description: "Aplikasi Kasir PWA Terisolasi JapraERP (72h Offline Mode)",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0b0f14",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[var(--pos-bg)] text-[var(--pos-ink)] antialiased">
        <PosSessionProvider>{children}</PosSessionProvider>
      </body>
    </html>
  );
}
