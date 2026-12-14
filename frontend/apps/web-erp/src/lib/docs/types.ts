import type { AppTarget, GuideCategoryId } from "./catalog";
import type { PlanBadgeTier } from "./plans";

export const DOCS_LOCALES = ["en", "id"] as const;

export type DocsLocale = (typeof DOCS_LOCALES)[number];

export const DEFAULT_DOCS_LOCALE: DocsLocale = "en";

export type LocalizedValue<T> = Record<DocsLocale, T>;

/** Builds a bilingual lookup record for both supported documentation locales. */
export function mapDocsLocales<T>(
  mapper: (locale: DocsLocale) => T
): Record<DocsLocale, T> {
  return {
    en: mapper("en"),
    id: mapper("id"),
  };
}

export type InlineToken =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "bold"; children: InlineToken[] }
  | { type: "italic"; children: InlineToken[] }
  | {
      type: "link";
      label: InlineToken[];
      href: string;
      isExternal: boolean;
    };

export interface DocHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

export interface ListItem {
  inlines: InlineToken[];
  children: ListBlock[];
}

export interface ListBlock {
  type: "list";
  ordered: boolean;
  items: ListItem[];
}

export interface FlowNode {
  id: string;
  step: string | null;
  actor: string;
  action: string;
}

export interface FlowEdge {
  from: string;
  to: string;
  label: string;
  kind: "solid" | "dashed";
}

export type CalloutVariant = "tip" | "important" | "warning" | "note" | "quote";

export type TableAlignment = "left" | "center" | "right";

export type DocBlock =
  | {
      type: "heading";
      level: 2 | 3;
      id: string;
      text: string;
      inlines: InlineToken[];
    }
  | {
      type: "paragraph";
      inlines: InlineToken[];
    }
  | ListBlock
  | {
      type: "table";
      headers: InlineToken[][];
      alignments: TableAlignment[];
      rows: InlineToken[][][];
    }
  | {
      type: "callout";
      variant: CalloutVariant;
      title: string;
      blocks: DocBlock[];
    }
  | {
      type: "code";
      language: string;
      code: string;
    }
  | {
      type: "flowDiagram";
      nodes: FlowNode[];
      edges: FlowEdge[];
    }
  | {
      type: "hr";
    };

export interface ParsedDocument {
  filename: string;
  title: string;
  leadText: string | null;
  blocks: DocBlock[];
  headings: DocHeading[];
  readingMinutes: number;
  sectionTitles: string[];
}

export interface GuideSearchEntry {
  slug: string;
  code: string;
  title: string;
  shortTitle: string;
  category: GuideCategoryId;
  categoryLabel: string;
  appTarget: AppTarget;
  minPlan: PlanBadgeTier;
  planExtras?: readonly PlanBadgeTier[];
  summary: string;
  audience: string;
  planSummary?: string;
  keywords: readonly string[];
  headings: readonly string[];
  readingMinutes: number;
  isRoleGuide: boolean;
}

export interface AccessMatrixData {
  headers: string[];
  rows: string[][];
}
