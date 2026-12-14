import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocsChapterContent } from "@/components/landing/docs/DocsChapterContent";
import { DocsPageShell } from "@/components/landing/docs/DocsPageShell";
import {
  GUIDE_CHAPTERS,
  getGuideBySlug,
  getLocalizedGuide,
  getPrevNextGuides,
} from "@/lib/docs/catalog";
import { loadDocByFilename } from "@/lib/docs/markdownParser";
import { mapDocsLocales } from "@/lib/docs/types";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams(): Array<{ slug: string }> {
  return GUIDE_CHAPTERS.map((chapter) => ({ slug: chapter.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) {
    return { title: "Guide Not Found" };
  }

  const localized = getLocalizedGuide(guide, "en");
  const siteUrl = await getSiteUrl();
  const url = `${siteUrl}/docs/${guide.slug}`;

  return {
    title: `${localized.title} · JapraERP Guide`,
    description: localized.summary,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "en_US",
      url,
      title: `${localized.title} · JapraERP Guide`,
      description: localized.summary,
    },
  };
}

export default async function DocsChapterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const docsByLocale = mapDocsLocales((locale) =>
    loadDocByFilename(guide.filename, locale)
  );
  const { prev, next } = getPrevNextGuides(guide.slug);

  return (
    <DocsPageShell>
      <DocsChapterContent
        guide={guide}
        docsByLocale={docsByLocale}
        prev={prev}
        next={next}
      />
    </DocsPageShell>
  );
}
