import { PosThemeProvider } from "@/components/pos/theme/PosThemeProvider";
import { PosToaster } from "@/components/pos/ui";
import { PosSessionProvider } from "@/lib/pos/PosSessionContext";
import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "JapraERP POS — Terminal Kasir Offline-First",
  description: "Terminal kasir PWA terisolasi JapraERP dengan ketahanan offline 72 jam.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fdf5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#141211" },
  ],
};

/**
 * Prevents theme flash before hydration on both online and offline cold starts.
 */
const posThemeBootScript = `
(function(){try{
  var el=document.documentElement;
  var stored=window.localStorage.getItem('japra:pos:theme');
  var next=(stored==='light'||stored==='dark')?stored:'light';
  el.classList.remove('light','dark');
  el.classList.add(next);
}catch(_){}})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`light ${plusJakarta.variable} ${jetbrainsMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: posThemeBootScript }} />
      </head>
      <body className="relative isolate min-h-svh bg-bg text-ink antialiased">
        <div aria-hidden="true" className="pos-warm-glow no-print" />
        <PosThemeProvider>
          <PosSessionProvider>{children}</PosSessionProvider>
          <PosToaster />
        </PosThemeProvider>
      </body>
    </html>
  );
}
