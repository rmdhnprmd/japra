import type { Metadata, Viewport } from "next";
import { Funnel_Display, JetBrains_Mono, Onest } from "next/font/google";
import { AgentationDev } from "@/components/landing/primitives/AgentationDev";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
  display: "swap",
});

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

/**
 * Runs before first paint: locks the dark theme (.dark) and arms the hero intro state.
 */
const themeScript = `
(function(){try{
  var el=document.documentElement;
  el.classList.remove('light');
  el.classList.add('dark');
  var h=window.location.hash;
  if(window.location.pathname==='/'&&(!h||h==='#top')&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&window.scrollY<48){
    el.setAttribute('data-intro-state','pending');
    setTimeout(function(){if(el.getAttribute('data-intro-state')==='pending'){el.setAttribute('data-intro-timed-out','1');el.setAttribute('data-intro-state','done');}},7000);
  }else{
    el.setAttribute('data-intro-state','done');
  }
}catch(e){}})();
`;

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
      className={`dark ${onest.variable} ${funnel.variable} ${jetbrainsMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-svh overflow-x-clip">
        {children}
        {process.env.NODE_ENV === "development" && <AgentationDev />}
      </body>
    </html>
  );
}
