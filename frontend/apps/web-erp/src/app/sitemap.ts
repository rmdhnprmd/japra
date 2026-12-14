import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://japra.com";

import { GUIDE_CHAPTERS } from "@/lib/docs/catalog";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/docs`, changeFrequency: "weekly", priority: 0.9 },
    ...GUIDE_CHAPTERS.map((chapter) => ({
      url: `${SITE_URL}/docs/${chapter.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.75,
    })),
  ];
}
