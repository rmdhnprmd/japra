import type { Metadata } from "next";
import { LandingBackground } from "@/components/landing/layout/LandingBackground";
import { LandingFooter } from "@/components/landing/layout/LandingFooter";
import { LandingHeader } from "@/components/landing/layout/LandingHeader";
import { MotionController } from "@/components/landing/motion/MotionController";
import { NorthStageController } from "@/components/landing/motion/NorthStageController";
import { SmoothScroll } from "@/components/landing/motion/SmoothScroll";
import { CtaSection } from "@/components/landing/sections/CtaSection";
import { PricingSection } from "@/components/landing/sections/PricingSection";
import { PRICING_SECTION } from "@/components/landing/content/pricingContent";
import { OG_IMAGE_VERSION } from "@/lib/og-image/config";
import { getSiteUrl } from "@/lib/site-url";
import "@/styles/landing.css";

const TITLE = "Pricing — Plans That Scale With Your Branches | JapraERP";
const DESCRIPTION = PRICING_SECTION.footnote;

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();

  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: `${siteUrl}/pricing` },
    openGraph: {
      type: "website",
      url: `${siteUrl}/pricing`,
      siteName: "JapraERP",
      title: TITLE,
      description: DESCRIPTION,
      locale: "en_US",
      images: [
        {
          url: `${siteUrl}/pricing/opengraph-image?v=${OG_IMAGE_VERSION}`,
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
      images: [`${siteUrl}/pricing/twitter-image?v=${OG_IMAGE_VERSION}`],
    },
  };
}

/**
 * Dedicated Pricing route (/pricing) styled after north.cloud/pricing,
 * paired with on-page CtaSection (#cta) for interactive DemoRequestForm plan selection.
 */
export default function PricingPage() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
      >
        Skip to main content
      </a>

      <LandingHeader />
      <SmoothScroll />
      <MotionController />
      <NorthStageController />

      <main id="main" className="relative isolate">
        <LandingBackground />
        <PricingSection />
        <CtaSection />
      </main>

      <LandingFooter />
    </>
  );
}
