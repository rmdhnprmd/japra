import type { Metadata, Viewport } from "next";
import { Funnel_Display, JetBrains_Mono, Urbanist } from "next/font/google";
import { PublicPointerEffects } from "@/components/landing/pointer/PublicPointerEffects";
import { AgentationDev } from "@/components/landing/primitives/AgentationDev";
import { PageTransitionProvider } from "@/components/landing/transition/PageTransitionProvider";
import { ErpToaster } from "@/components/shared/ErpToaster";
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

/**
 * Runs before first paint: applies saved ERP theme on workspace routes while keeping
 * public landing/auth routes locked to dark, and arms the hero intro state.
 */
const themeScript = `
(function(){try{
  var el=document.documentElement;
  var p=window.location.pathname;
  var isPublicOrAuth=p==='/'||p==='/about'||p==='/pricing'||p.indexOf('/docs')===0||p.indexOf('/login')===0||p.indexOf('/signup')===0||p.indexOf('/onboarding')===0||p.indexOf('/admin')===0;
  var stored=null;
  try{stored=window.localStorage.getItem('japra:erp:theme');}catch(_){}
  var nextTheme=(!isPublicOrAuth&&stored==='light')?'light':'dark';
  el.classList.remove('light','dark');
  el.classList.add(nextTheme);
  var h=window.location.hash;
  var prefersReduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var navEntry=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];
  var navType=navEntry?navEntry.type:'navigate';
  var savedRaw=null;
  try{savedRaw=window.sessionStorage.getItem('japra:landing:scrollY');}catch(_){}
  var savedY=savedRaw!==null?Number(savedRaw):0;
  var isRestoreNav=navType==='reload'||navType==='back_forward';
  var shouldRestore=window.location.pathname==='/'&&(!h||h==='#top')&&!prefersReduce&&isRestoreNav&&Number.isFinite(savedY)&&savedY>=48;
  if(shouldRestore){
    if('scrollRestoration' in history){history.scrollRestoration='manual';}
    window.__japraRestoreScrollY=savedY;
    el.setAttribute('data-intro-state','done');
    el.setAttribute('data-scroll-restoring','1');
    setTimeout(function(){
      if(el.getAttribute('data-scroll-restoring')==='1'){
        el.removeAttribute('data-scroll-restoring');
        if('scrollRestoration' in history){history.scrollRestoration='auto';}
      }
    },1800);
  }else{
    if('scrollRestoration' in history){history.scrollRestoration='auto';}
    if(window.location.pathname==='/'&&(!h||h==='#top')&&!prefersReduce&&window.scrollY<48){
      el.setAttribute('data-intro-state','pending');
      setTimeout(function(){if(el.getAttribute('data-intro-state')==='pending'){el.setAttribute('data-intro-timed-out','1');el.setAttribute('data-intro-state','done');}},7000);
    }else{
      el.setAttribute('data-intro-state','done');
    }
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
      className={`dark ${funnel.variable} ${jetbrainsMono.variable} ${urbanist.variable} antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700,800,900&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
