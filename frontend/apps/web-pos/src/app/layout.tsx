import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JapraERP POS — Terminal Kasir Offline-First",
  description: "Aplikasi Kasir PWA Terisolasi JapraERP (72h Offline Mode)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
        {children}
      </body>
    </html>
  );
}

