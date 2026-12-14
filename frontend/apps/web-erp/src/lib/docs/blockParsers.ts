import {
  parseInlineTokens,
  slugifyHeading,
  stripInlineFormatting,
} from "./inlineParser";
import { parseMermaidFlowchart } from "./mermaidParser";
import {
  DEFAULT_DOCS_LOCALE,
  type CalloutVariant,
  type DocBlock,
  type DocHeading,
  type DocsLocale,
  type InlineToken,
  type ListBlock,
  type ListItem,
  type ParsedDocument,
  type TableAlignment,
} from "./types";

const HR_REGEX = /^(?:-{3,}|\*{3,}|_{3,})$/;
const HEADING_REGEX = /^(#{1,3})\s+(.+)$/;
const LIST_MARKER_REGEX = /^(\s*)(?:([-*+])|(\d+)\.)\s+(.*)$/;
const FENCE_REGEX = /^```([\w-]*)\s*$/;
const ALERT_HEADER_REGEX = /^\[!(TIP|IMPORTANT|WARNING|NOTE|CAUTION)\]\s*(.*)$/i;

const CALLOUT_TITLES: Record<DocsLocale, Record<CalloutVariant, string>> = {
  en: {
    tip: "Practical Tip",
    important: "Important",
    warning: "Warning",
    note: "Note",
    quote: "Summary",
  },
  id: {
    tip: "Tips Praktis",
    important: "Penting",
    warning: "Perhatian",
    note: "Catatan",
    quote: "Ringkasan",
  },
};

const CALLOUT_VARIANT_MAP: Record<string, CalloutVariant> = {
  tip: "tip",
  important: "important",
  warning: "warning",
  caution: "warning",
  note: "note",
};

/**
 * Removes internal authoring notes (`> [!NOTE] Perlu konfirmasi: ...`) so they
 * never render in the public landing documentation.
 */
export function sanitizePublicMarkdown(raw: string): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let skippingConfirmBlock = false;

  for (const line of lines) {
    if (!skippingConfirmBlock) {
      if (/^>\s*\[!NOTE\]\s*Perlu konfirmasi\b/i.test(line)) {
        skippingConfirmBlock = true;
        continue;
      }
      out.push(line);
      continue;
    }

    if (/^>/.test(line)) continue;

    skippingConfirmBlock = false;
    if (
      line.trim() === "" &&
      out.length > 0 &&
      out[out.length - 1]?.trim() === ""
    ) {
      continue;
    }
    out.push(line);
  }

  return out.join("\n");
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }

  const cells: string[] = [];
  let current = "";
  let inCode = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }

  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableRow(trimmed);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()))
  );
}

function parseTableAlignments(line: string): TableAlignment[] {
  return splitTableRow(line).map((cell) => {
    const c = cell.trim();
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });
}

function isTableStart(lines: string[], index: number): boolean {
  const current = lines[index]?.trim() ?? "";
  const next = lines[index + 1] ?? "";
  return current.includes("|") && index + 1 < lines.length && isTableSeparatorLine(next);
}

function parseTableBlock(
  lines: string[],
  startIndex: number
): { block: Extract<DocBlock, { type: "table" }>; nextIndex: number } {
  const headers = splitTableRow(lines[startIndex] ?? "").map((cell) =>
    parseInlineTokens(cell)
  );
  const alignments = parseTableAlignments(lines[startIndex + 1] ?? "");

  let i = startIndex + 2;
  const rows: InlineToken[][][] = [];
  while (i < lines.length) {
    const rowLine = lines[i] ?? "";
    if (rowLine.trim() === "" || !rowLine.includes("|")) break;
    rows.push(splitTableRow(rowLine).map((cell) => parseInlineTokens(cell)));
    i += 1;
  }

  return {
    block: { type: "table", headers, alignments, rows },
    nextIndex: i,
  };
}

function matchListMarker(line: string): {
  indent: number;
  ordered: boolean;
  text: string;
} | null {
  const match = line.match(LIST_MARKER_REGEX);
  if (!match) return null;
  return {
    indent: match[1]?.length ?? 0,
    ordered: Boolean(match[3]),
    text: match[4] ?? "",
  };
}

function getLeadingSpaces(line: string): number {
  return line.match(/^(\s*)/)?.[1]?.length ?? 0;
}

function parseListBlock(
  lines: string[],
  startIndex: number,
  baseIndent: number,
  ordered: boolean
): { block: ListBlock; nextIndex: number } {
  const items: ListItem[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      const nextNonEmpty = lines.slice(i + 1).find((l) => l.trim() !== "");
      if (
        nextNonEmpty &&
        getLeadingSpaces(nextNonEmpty) >= baseIndent &&
        (Boolean(matchListMarker(nextNonEmpty)) ||
          getLeadingSpaces(nextNonEmpty) > baseIndent)
      ) {
        i += 1;
        continue;
      }
      break;
    }

    const marker = matchListMarker(line);
    if (!marker) {
      const indent = getLeadingSpaces(line);
      if (indent > baseIndent && items.length > 0 && !line.trim().startsWith(">")) {
        items[items.length - 1]?.inlines.push(...parseInlineTokens(` ${line.trim()}`));
        i += 1;
        continue;
      }
      break;
    }

    if (marker.indent < baseIndent) break;

    if (marker.indent > baseIndent) {
      if (items.length === 0) break;
      const nested = parseListBlock(lines, i, marker.indent, marker.ordered);
      items[items.length - 1]?.children.push(nested.block);
      i = nested.nextIndex;
      continue;
    }

    if (marker.ordered !== ordered) break;

    items.push({
      inlines: parseInlineTokens(marker.text.trim()),
      children: [],
    });
    i += 1;
  }

  return {
    block: { type: "list", ordered, items },
    nextIndex: i,
  };
}

function parseFenceBlock(
  lines: string[],
  startIndex: number,
  language: string
): { block: DocBlock; nextIndex: number } {
  const codeLines: string[] = [];
  let i = startIndex + 1;

  while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
    codeLines.push(lines[i] ?? "");
    i += 1;
  }
  if (i < lines.length) i += 1;

  const rawCode = codeLines.join("\n");
  if (language === "mermaid") {
    const flow = parseMermaidFlowchart(rawCode);
    if (flow) {
      return {
        block: { type: "flowDiagram", nodes: flow.nodes, edges: flow.edges },
        nextIndex: i,
      };
    }
  }

  return {
    block: { type: "code", language: language || "text", code: rawCode },
    nextIndex: i,
  };
}

function parseCalloutBlock(
  filename: string,
  lines: string[],
  startIndex: number,
  locale: DocsLocale
): { block: Extract<DocBlock, { type: "callout" }> | null; nextIndex: number } {
  const quoteLines: string[] = [];
  let i = startIndex;

  while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
    quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
    i += 1;
  }

  let variant: CalloutVariant = "quote";
  let customTitle: string | null = null;
  const alertMatch = (quoteLines[0] ?? "").match(ALERT_HEADER_REGEX);

  if (alertMatch) {
    const tag = (alertMatch[1] ?? "note").toLowerCase();
    variant = CALLOUT_VARIANT_MAP[tag] ?? "note";
    const remainder = (alertMatch[2] ?? "").trim();
    quoteLines.shift();
    if (remainder) {
      customTitle = stripInlineFormatting(remainder);
    }
  }

  const innerParsed = parseMarkdownDocument(
    `${filename}#callout-${i}`,
    quoteLines.join("\n"),
    locale
  );

  if (innerParsed.blocks.length === 0) {
    return { block: null, nextIndex: i };
  }

  return {
    block: {
      type: "callout",
      variant,
      title: customTitle ?? CALLOUT_TITLES[locale][variant],
      blocks: innerParsed.blocks,
    },
    nextIndex: i,
  };
}

function isParagraphBoundary(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  const trimmed = line.trim();
  return (
    trimmed === "" ||
    /^(#{1,3})\s+/.test(line) ||
    /^```/.test(trimmed) ||
    trimmed.startsWith(">") ||
    HR_REGEX.test(trimmed) ||
    Boolean(matchListMarker(line)) ||
    isTableStart(lines, index)
  );
}

function parseParagraphBlock(
  lines: string[],
  startIndex: number
): { joinedText: string; block: Extract<DocBlock, { type: "paragraph" }>; nextIndex: number } {
  const paraLines: string[] = [(lines[startIndex] ?? "").trim()];
  let i = startIndex + 1;

  while (i < lines.length && !isParagraphBoundary(lines, i)) {
    paraLines.push((lines[i] ?? "").trim());
    i += 1;
  }

  const joinedText = paraLines.join(" ");
  return {
    joinedText,
    block: { type: "paragraph", inlines: parseInlineTokens(joinedText) },
    nextIndex: i,
  };
}

/**
 * Parses sanitized guide markdown into structured AST blocks, TOC headings,
 * and estimated reading duration.
 */
export function parseMarkdownDocument(
  filename: string,
  rawMarkdown: string,
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
): ParsedDocument {
  const sanitized = sanitizePublicMarkdown(rawMarkdown);
  const lines = sanitized.split("\n");

  let title = filename.replace(/\.md$/, "");
  let leadText: string | null = null;
  let skippedTopHeading = false;

  const blocks: DocBlock[] = [];
  const headings: DocHeading[] = [];
  const usedIds = new Map<string, number>();

  const uniqueHeadingId = (text: string): string => {
    const base = slugifyHeading(text);
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }

    if (HR_REGEX.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    const headingMatch = line.match(HEADING_REGEX);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const rawHeading = headingMatch[2]?.trim() ?? "";
      const cleanText = stripInlineFormatting(rawHeading);

      if (level === 1 && !skippedTopHeading) {
        title = cleanText;
        skippedTopHeading = true;
        i += 1;
        continue;
      }

      const normalizedLevel: 2 | 3 = level <= 2 ? 2 : 3;
      const id = uniqueHeadingId(cleanText);
      headings.push({ id, level: normalizedLevel, text: cleanText });
      blocks.push({
        type: "heading",
        level: normalizedLevel,
        id,
        text: cleanText,
        inlines: parseInlineTokens(rawHeading),
      });
      i += 1;
      continue;
    }

    const fenceMatch = trimmed.match(FENCE_REGEX);
    if (fenceMatch) {
      const parsed = parseFenceBlock(
        lines,
        i,
        (fenceMatch[1] ?? "").toLowerCase()
      );
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const parsed = parseCalloutBlock(filename, lines, i, locale);
      if (parsed.block) blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    if (isTableStart(lines, i)) {
      const parsed = parseTableBlock(lines, i);
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    const listMarker = matchListMarker(line);
    if (listMarker) {
      const parsed = parseListBlock(
        lines,
        i,
        listMarker.indent,
        listMarker.ordered
      );
      blocks.push(parsed.block);
      i = parsed.nextIndex;
      continue;
    }

    const parsedParagraph = parseParagraphBlock(lines, i);
    if (!leadText && blocks.length === 0) {
      leadText = stripInlineFormatting(parsedParagraph.joinedText);
    }
    blocks.push(parsedParagraph.block);
    i = parsedParagraph.nextIndex;
  }

  const wordCount = sanitized.split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(2, Math.round(wordCount / 185));

  return {
    filename,
    title,
    leadText,
    blocks,
    headings,
    readingMinutes,
    sectionTitles: headings.filter((h) => h.level === 2).map((h) => h.text),
  };
}
