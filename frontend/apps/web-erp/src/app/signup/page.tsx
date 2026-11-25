import type { Metadata } from "next";
import { SignupWorkspace } from "@/components/auth/signup/SignupWorkspace";
import { OG_IMAGE_VERSION } from "@/lib/og-image/config";
import { getSiteUrl } from "@/lib/site-url";

const TITLE = "Start Your 14-Day Free Trial";
const OG_TITLE = `${TITLE} | JapraERP`;
const DESCRIPTION =
  "Launch multi-branch ERP, POS, and approval controls in one workspace. Start your 14-day free trial without a credit card.";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await getSiteUrl();

  return {
    title: TITLE,
    description: DESCRIPTION,
    openGraph: {
      type: "website",
      url: `${siteUrl}/signup`,
      siteName: "JapraERP",
      title: OG_TITLE,
      description: DESCRIPTION,
      locale: "en_US",
      images: [
        {
          url: `${siteUrl}/signup/opengraph-image?v=${OG_IMAGE_VERSION}`,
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
      images: [`${siteUrl}/signup/twitter-image?v=${OG_IMAGE_VERSION}`],
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function SignupPage() {
  return <SignupWorkspace />;
}

