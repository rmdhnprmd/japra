import type { Metadata } from "next";
import { ArchitectureSection } from "@/components/landing/sections/ArchitectureSection";
import { BlueprintSeamChrome } from "@/components/landing/primitives/BlueprintSeamChrome";
import { BridgeSection } from "@/components/landing/sections/BridgeSection";
import { CapabilitiesDialSection } from "@/components/landing/sections/CapabilitiesDialSection";
import { CtaSection } from "@/components/landing/sections/CtaSection";
import { ExplainerSection } from "@/components/landing/sections/ExplainerSection";
import { HeroSection } from "@/components/landing/sections/HeroSection";
import { LandingBackground } from "@/components/landing/layout/LandingBackground";
import { LandingFooter } from "@/components/landing/layout/LandingFooter";
import { LandingHeader } from "@/components/landing/layout/LandingHeader";
import { ModulesSection } from "@/components/landing/sections/ModulesSection";
import { SmoothScroll } from "@/components/landing/motion/SmoothScroll";
import { MotionController } from "@/components/landing/motion/MotionController";
import { NorthStageController } from "@/components/landing/motion/NorthStageController";
import { ScrollRestorationController } from "@/components/landing/motion/ScrollRestorationController";
import { HeroIntroAnimator } from "@/components/landing/hero/HeroIntroAnimator";
import { HERO } from "@/components/landing/content/heroContent";
import { OG_IMAGE_VERSION } from "@/lib/og-image/config";
import { getSiteUrl } from "@/lib/site-url";
import "@/styles/landing.css";

const TITLE = "JapraERP — One Source of Truth for Multi-Branch Operations";
const DESCRIPTION =
  "Multi-branch cloud ERP & POS by PT Japra Solusi Teknologi: sub-10ms checkout, 72-hour offline continuity, automated double-entry ledger, PSAK 202 moving-average COGS, and 24 SoD control rules.";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();

  return {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: siteUrl },
    openGraph: {
      type: "website",
      url: siteUrl,
      siteName: "JapraERP",
      title: TITLE,
      description: DESCRIPTION,
      locale: "en_US",
      images: [
        {
          url: `${siteUrl}/opengraph-image?v=${OG_IMAGE_VERSION}`,
          width: 1200,
          height: 630,
          alt: TITLE,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: DESCRIPTION,
      images: [`${siteUrl}/twitter-image?v=${OG_IMAGE_VERSION}`],
    },
  };
}

function buildJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: "PT Japra Solusi Teknologi",
        alternateName: "Japra Technologies",
        url: siteUrl,
        logo: `${siteUrl}/favicon.ico`,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: "JapraERP",
        description: DESCRIPTION,
        inLanguage: "en-US",
        publisher: { "@id": `${siteUrl}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteUrl}/#software`,
        name: "JapraERP",
        url: siteUrl,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: HERO.subheadline,
        featureList: [
          "Automated double-entry ledger",
          "Sub-10ms POS checkout",
          "72-hour offline POS continuity",
          "Moving-average COGS (PSAK 202)",
          "PostgreSQL Row-Level Security tenant isolation",
          "24 Separation-of-Duties (SoD) control rules",
        ],
        offers: {
          "@type": "Offer",
          name: "14-Day Free Trial",
          price: "0",
          priceCurrency: "IDR",
          url: `${siteUrl}/pricing`,
        },
        publisher: { "@id": `${siteUrl}/#organization` },
      },
    ],
  };
}

/**
 * Public company profile page — React Server Component shell.
 * Client islands are isolated in leaf components (header, animation, form, 3D stack).
 */
export default async function CompanyProfilePage() {
  const siteUrl = await getSiteUrl();
  const jsonLd = buildJsonLd(siteUrl);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
      >
        Skip to main content
      </a>

      <HeroIntroAnimator />
      <LandingHeader />

      {/* Client islands: smooth scroll + reveal + scroll restoration + North.cloud portal controller */}
      <ScrollRestorationController />
      <SmoothScroll />
      <MotionController />
      <NorthStageController />

      <main id="main" className="relative isolate">
        <LandingBackground />
        <div data-bridge-pin className="hero-bridge-stage">
          <div data-bridge-curtain className="hero-bridge-curtain">
            <div data-bridge-curtain-inner className="relative">
              <HeroSection />
              <BridgeSection />
            </div>
          </div>
        </div>
        <div className="bridge-reveal-follower relative z-10">
          <CapabilitiesDialSection />
        </div>

        <div data-north-region data-scroll-theme="black" className="relative">
          <div data-north-portal className="pointer-events-none relative z-20">
            <div
              data-north-portal-frame
              data-scroll-theme="neue"
              className="pointer-events-auto relative overflow-x-clip"
            >
              <div data-seam-pin="" className="relative">
                <ModulesSection />
                <ArchitectureSection />
                <BlueprintSeamChrome />
              </div>
            </div>
          </div>

          <ExplainerSection />
        </div>

        <CtaSection />
      </main>

      <LandingFooter />
    </>
  );
}
