import { GUIDE_CHAPTERS } from "./catalogData";
import type { PlanBadgeTier } from "./plans";
import type { DocsLocale, LocalizedValue } from "./types";

export { GUIDE_CHAPTERS } from "./catalogData";

export type GuideCategoryId =
  | "quick-start"
  | "leadership"
  | "branch-operations"
  | "pos-cashier"
  | "reference";

export type AppTarget = "web-erp" | "web-pos" | "web-erp + web-pos";

interface GuideMetaBase {
  readonly slug: string;
  readonly filename: string;
  readonly category: GuideCategoryId;
  readonly appTarget: AppTarget;
  readonly minPlan: PlanBadgeTier;
  readonly planExtras?: readonly PlanBadgeTier[];
  readonly isRoleGuide: boolean;
  readonly isFaq?: boolean;
}

export interface GuideMeta extends GuideMetaBase {
  readonly code: LocalizedValue<string>;
  readonly title: LocalizedValue<string>;
  readonly shortTitle: LocalizedValue<string>;
  readonly categoryLabel: LocalizedValue<string>;
  readonly summary: LocalizedValue<string>;
  readonly audience: LocalizedValue<string>;
  readonly planSummary?: LocalizedValue<string>;
  readonly keywords: LocalizedValue<readonly string[]>;
}

export interface LocalizedGuideMeta extends GuideMetaBase {
  readonly code: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly categoryLabel: string;
  readonly summary: string;
  readonly audience: string;
  readonly planSummary?: string;
  readonly keywords: readonly string[];
}

export const HUB_GUIDE_FILENAME = "README.md";

export const GUIDE_CATEGORY_FILTERS: readonly {
  id: "all" | GuideCategoryId;
  label: LocalizedValue<string>;
}[] = [
  { id: "all", label: { en: "All Guides", id: "Semua Panduan" } },
  { id: "quick-start", label: { en: "Quick Start", id: "Mulai Cepat" } },
  {
    id: "leadership",
    label: { en: "Owners & Managers", id: "Pemilik & Manajer" },
  },
  {
    id: "branch-operations",
    label: { en: "Branch Operations", id: "Operasional Cabang" },
  },
  {
    id: "pos-cashier",
    label: { en: "Cashier (web-pos)", id: "Kasir (web-pos)" },
  },
  {
    id: "reference",
    label: { en: "Cross-Role & FAQ", id: "Lintas Role & FAQ" },
  },
] as const;

const BY_SLUG = new Map<string, GuideMeta>(
  GUIDE_CHAPTERS.map((chapter) => [chapter.slug, chapter])
);

const BY_FILENAME = new Map<string, GuideMeta>(
  GUIDE_CHAPTERS.map((chapter) => [chapter.filename, chapter])
);

export function getGuideBySlug(slug: string): GuideMeta | undefined {
  return BY_SLUG.get(slug);
}

export function getGuideByFilename(filename: string): GuideMeta | undefined {
  return BY_FILENAME.get(filename);
}

export function getLocalizedGuide(
  guide: GuideMeta,
  locale: DocsLocale
): LocalizedGuideMeta {
  return {
    slug: guide.slug,
    filename: guide.filename,
    code: guide.code[locale],
    title: guide.title[locale],
    shortTitle: guide.shortTitle[locale],
    category: guide.category,
    categoryLabel: guide.categoryLabel[locale],
    appTarget: guide.appTarget,
    minPlan: guide.minPlan,
    planExtras: guide.planExtras,
    summary: guide.summary[locale],
    audience: guide.audience[locale],
    planSummary: guide.planSummary?.[locale],
    keywords: guide.keywords[locale],
    isRoleGuide: guide.isRoleGuide,
    isFaq: guide.isFaq,
  };
}

export function getPrevNextGuides(slug: string): {
  prev: GuideMeta | null;
  next: GuideMeta | null;
} {
  const idx = GUIDE_CHAPTERS.findIndex((item) => item.slug === slug);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? GUIDE_CHAPTERS[idx - 1] ?? null : null,
    next:
      idx < GUIDE_CHAPTERS.length - 1
        ? GUIDE_CHAPTERS[idx + 1] ?? null
        : null,
  };
}

/**
 * Resolves internal relative `.md` links (plus optional `#hash`) from `docs/panduan/`
 * into clean public Next.js App Router `/docs/*` paths.
 */
export function resolveMarkdownHref(rawHref: string): {
  href: string;
  isExternal: boolean;
} {
  const trimmed = rawHref.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("mailto:")
  ) {
    return { href: trimmed, isExternal: true };
  }

  if (trimmed.startsWith("#")) {
    return { href: trimmed, isExternal: false };
  }

  const hashIndex = trimmed.indexOf("#");
  const filePart = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const hashPart = hashIndex === -1 ? "" : trimmed.slice(hashIndex);
  const normalizedFile = filePart.replace(/^\.\//, "");

  if (normalizedFile === HUB_GUIDE_FILENAME || normalizedFile === "README") {
    return { href: `/docs${hashPart}`, isExternal: false };
  }

  const match = BY_FILENAME.get(normalizedFile);
  if (match) {
    return { href: `/docs/${match.slug}${hashPart}`, isExternal: false };
  }

  return { href: trimmed, isExternal: false };
}
