"use client";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import { getLocalizedGuide, type GuideMeta } from "@/lib/docs/catalog";
import type { DocsLocale, ParsedDocument } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { GuideDocHeader } from "./GuideDocHeader";
import { GuideMarkdownRenderer } from "./GuideMarkdownRenderer";
import { GuidePagination } from "./GuidePagination";
import { GuideSidebarNav } from "./GuideSidebarNav";
import { GuideTocRail } from "./GuideTocRail";

interface DocsChapterContentProps {
  guide: GuideMeta;
  docsByLocale: Record<DocsLocale, ParsedDocument>;
  prev: GuideMeta | null;
  next: GuideMeta | null;
}

export function DocsChapterContent({
  guide,
  docsByLocale,
  prev,
  next,
}: DocsChapterContentProps) {
  const { locale, copy } = useDocsLocale();
  const localizedGuide = getLocalizedGuide(guide, locale);
  const parsed = docsByLocale[locale];

  return (
    <>
      {/* Band 1: Obsidian Black Contextual Header */}
      <div
        data-scroll-theme="black"
        className="pt-28 pb-10 sm:pt-32 sm:pb-12"
      >
        <GuideDocHeader
          title={parsed.title || localizedGuide.title}
          description={localizedGuide.summary}
          code={localizedGuide.code}
          categoryLabel={localizedGuide.categoryLabel}
          appTarget={localizedGuide.appTarget}
          minPlan={localizedGuide.minPlan}
          planExtras={localizedGuide.planExtras}
          planSummary={localizedGuide.planSummary}
          readingMinutes={parsed.readingMinutes}
          backHref="/docs"
          backLabel={copy.header.backLabel}
          breadcrumbs={[
            { label: copy.header.breadcrumbsRoot, href: "/docs" },
            { label: localizedGuide.categoryLabel },
            { label: localizedGuide.shortTitle },
          ]}
        />
      </div>

      {/* Band 2: Slate-Silver Focused Editorial Reader */}
      <div
        data-scroll-theme="neue"
        data-nav-light-zone="true"
        className="py-12 sm:py-16 lg:py-20"
      >
        <div data-ptx-block="" className="bp-container">
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={["tl", "tr", "bl", "br"]}
            className="relative bg-[#f8fcfd]/20 p-5 sm:p-8 lg:p-10"
          >
            <div className="mx-auto grid max-w-[88rem] grid-cols-1 gap-8 lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[17rem_minmax(0,1fr)_15.5rem] xl:gap-10">
              <GuideSidebarNav activeSlug={guide.slug} />

              <article className="min-w-0">
                <GuideTocRail headings={parsed.headings} variant="inline" />

                <GuideMarkdownRenderer
                  blocks={parsed.blocks}
                  isFaq={Boolean(guide.isFaq)}
                  locale={locale}
                />

                <GuidePagination prev={prev} next={next} />
              </article>

              <GuideTocRail headings={parsed.headings} variant="rail" />
            </div>
          </BlueprintCell>
        </div>
      </div>
    </>
  );
}
