import type { Metadata, Viewport } from "next";
import { Funnel_Display, JetBrains_Mono, Urbanist } from "next/font/google";
import { PublicPointerEffects } from "@/components/landing/pointer/PublicPointerEffects";
import { AgentationDev } from "@/components/landing/primitives/AgentationDev";
import { PageTransitionProvider } from "@/components/landing/transition/PageTransitionProvider";
import { ErpToaster } from "@/components/shared/ErpToaster";
import { THEME_BOOT_SCRIPT } from "@/lib/security/csp";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const funnel = Funnel_Display({
  variable: "--font-funnel",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();

  return {
    metadataBase: new URL(siteUrl),
    applicationName: "JapraERP",
    title: {
      default: "JapraERP — Multi-Branch ERP & POS | PT Japra Solusi Teknologi",
      template: "%s | JapraERP",
    },
    description:
      "Multi-branch cloud ERP & POS by PT Japra Solusi Teknologi: sub-10ms checkout, 72-hour offline continuity, automated double-entry ledger, PSAK 202 moving-average COGS, and 24 SoD control rules.",
    keywords: [
      "JapraERP",
      "Enterprise ERP Indonesia",
      "Multi-Branch ERP",
      "Offline POS",
      "Double-Entry Ledger",
      "PSAK 202 COGS",
      "Cloud POS",
      "PT Japra Solusi Teknologi",
    ],
    authors: [{ name: "PT Japra Solusi Teknologi", url: siteUrl }],
    creator: "PT Japra Solusi Teknologi",
    publisher: "PT Japra Solusi Teknologi",
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#121314",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`dark ${funnel.variable} ${jetbrainsMono.variable} ${urbanist.variable} antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700,800,900&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-svh overflow-x-clip">
        {children}
        <ErpToaster />
        <PageTransitionProvider />
        <PublicPointerEffects />
        {process.env.NODE_ENV === "development" && <AgentationDev />}
      </body>
    </html>
  );
}
