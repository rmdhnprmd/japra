import type { Metadata } from "next";
import { LandingBackground } from "@/components/landing/layout/LandingBackground";
import { LandingFooter } from "@/components/landing/layout/LandingFooter";
import { LandingHeader } from "@/components/landing/layout/LandingHeader";
import { MotionController } from "@/components/landing/motion/MotionController";
import { NorthStageController } from "@/components/landing/motion/NorthStageController";
import { SmoothScroll } from "@/components/landing/motion/SmoothScroll";
import { AboutSection } from "@/components/landing/sections/AboutSection";
import { CtaSection } from "@/components/landing/sections/CtaSection";
import { ABOUT } from "@/components/landing/content/aboutContent";
import { OG_IMAGE_VERSION } from "@/lib/og-image/config";
import { getSiteUrl } from "@/lib/site-url";
import "@/styles/landing.css";

const PAGE_TITLE = "About Us — Building the Operating System for Multi-Branch Business";
const OG_TITLE = `${PAGE_TITLE} | JapraERP`;
const DESCRIPTION = `${ABOUT.legalName} (${ABOUT.brand}) — ${ABOUT.vision}`;

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();

  return {
    title: PAGE_TITLE,
    description: DESCRIPTION,
    alternates: { canonical: `${siteUrl}/about` },
    openGraph: {
      type: "website",
      url: `${siteUrl}/about`,
      siteName: "JapraERP",
      title: OG_TITLE,
      description: DESCRIPTION,
      locale: "en_US",
      images: [
        {
          url: `${siteUrl}/about/opengraph-image?v=${OG_IMAGE_VERSION}`,
          width: 1200,
          height: 630,
          alt: OG_TITLE,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: OG_TITLE,
      description: DESCRIPTION,
      images: [`${siteUrl}/about/twitter-image?v=${OG_IMAGE_VERSION}`],
    },
  };
}

/**
 * Dedicated About Us route (/about) styled after north.cloud,
 * paired with on-page CtaSection (#cta) for demo & 14-day trial requests.
 */
export default function AboutPage() {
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
        <AboutSection />
        <CtaSection />
      </main>

      <LandingFooter />
    </>
  );
}

