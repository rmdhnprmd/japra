import fs from "node:fs";
import path from "node:path";

import { parseMarkdownDocument } from "./blockParsers";
import {
  GUIDE_CHAPTERS,
  getLocalizedGuide,
  HUB_GUIDE_FILENAME,
} from "./catalog";
import { inlineTokensToPlainText } from "./inlineParser";
import {
  DEFAULT_DOCS_LOCALE,
  type AccessMatrixData,
  type DocBlock,
  type DocsLocale,
  type GuideSearchEntry,
  type ParsedDocument,
} from "./types";

let cachedContentDir: string | null = null;

function resolveContentDirectory(): string {
  if (cachedContentDir) return cachedContentDir;

  const appLocalDir = path.join(process.cwd(), "src", "content", "panduan");
  if (fs.existsSync(/*turbopackIgnore: true*/ appLocalDir)) {
    cachedContentDir = appLocalDir;
    return appLocalDir;
  }

  const monorepoDir = path.join(
    process.cwd(),
    "frontend",
    "apps",
    "web-erp",
    "src",
    "content",
    "panduan"
  );
  if (fs.existsSync(/*turbopackIgnore: true*/ monorepoDir)) {
    cachedContentDir = monorepoDir;
    return monorepoDir;
  }

  throw new Error(
    `[docs] Could not locate src/content/panduan from cwd: ${process.cwd()}`
  );
}

/** Loads and parses a synced markdown guide file by filename and locale. */
export function loadDocByFilename(
  filename: string,
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
): ParsedDocument {
  const dir = resolveContentDirectory();
  const fallbackPath = path.join(/*turbopackIgnore: true*/ dir, filename);
  const localizedPath =
    locale === "en"
      ? path.join(/*turbopackIgnore: true*/ dir, "en", filename)
      : fallbackPath;

  const fullPath =
    localizedPath !== fallbackPath &&
    fs.existsSync(/*turbopackIgnore: true*/ localizedPath)
      ? localizedPath
      : fallbackPath;

  const raw = fs.readFileSync(/*turbopackIgnore: true*/ fullPath, "utf8");
  return parseMarkdownDocument(filename, raw, locale);
}

/** Builds search index metadata across all 13 public guide chapters for a locale. */
export function getAllSearchEntries(
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
): GuideSearchEntry[] {
  return GUIDE_CHAPTERS.map((chapter) => {
    const localized = getLocalizedGuide(chapter, locale);
    const parsed = loadDocByFilename(chapter.filename, locale);
    return {
      slug: localized.slug,
      code: localized.code,
      title: localized.title,
      shortTitle: localized.shortTitle,
      category: localized.category,
      categoryLabel: localized.categoryLabel,
      appTarget: localized.appTarget,
      minPlan: localized.minPlan,
      planExtras: localized.planExtras,
      summary: localized.summary,
      audience: localized.audience,
      planSummary: localized.planSummary,
      keywords: localized.keywords,
      headings: parsed.headings.map((h) => h.text),
      readingMinutes: parsed.readingMinutes,
      isRoleGuide: localized.isRoleGuide,
    };
  });
}

/**
 * Extracts the canonical Role vs Module table directly from README.md so the
 * /docs hub matrix stays synced with markdown changes.
 */
export function getHubAccessMatrix(
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
): AccessMatrixData | null {
  const hubDoc = loadDocByFilename(HUB_GUIDE_FILENAME, locale);
  const tableBlocks = hubDoc.blocks.filter(
    (block): block is Extract<DocBlock, { type: "table" }> =>
      block.type === "table"
  );

  // Pick the widest table (>= 6 cols) representing the Role vs Module matrix.
  const matrixTable = tableBlocks.find((tbl) => tbl.headers.length >= 6);
  if (!matrixTable) return null;

  return {
    headers: matrixTable.headers.map(inlineTokensToPlainText),
    rows: matrixTable.rows.map((row) => row.map(inlineTokensToPlainText)),
  };
}
