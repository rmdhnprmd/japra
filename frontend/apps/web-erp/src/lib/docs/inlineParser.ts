import { resolveMarkdownHref } from "./catalog";
import type { InlineToken } from "./types";

const INLINE_MARKERS = ["\\", "`", "[", "*"] as const;
const MAX_INLINE_DEPTH = 4;

/** Generates an ASCII URL anchor slug from markdown heading text. */
export function slugifyHeading(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~]/g, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/\s+/g, "-");

  return ascii || "bagian";
}

/** Strips inline markdown delimiters into normalized plain text. */
export function stripInlineFormatting(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Flattens parsed inline tokens back into plain text (e.g. for table cells). */
export function inlineTokensToPlainText(tokens: InlineToken[]): string {
  return tokens
    .map((token) => {
      if (token.type === "text" || token.type === "code") return token.text;
      if (token.type === "bold" || token.type === "italic") {
        return inlineTokensToPlainText(token.children);
      }
      return inlineTokensToPlainText(token.label);
    })
    .join("");
}

function findNextInlineMarker(input: string, startAfter: number): number {
  let nearest = input.length;
  for (const marker of INLINE_MARKERS) {
    const idx = input.indexOf(marker, startAfter);
    if (idx !== -1 && idx < nearest) {
      nearest = idx;
    }
  }
  return nearest;
}

/** Tokenizes inline markdown spans (`code`, links, bold, italic, escapes). */
export function parseInlineTokens(input: string, depth = 0): InlineToken[] {
  if (!input || depth > MAX_INLINE_DEPTH) {
    return input ? [{ type: "text", text: input }] : [];
  }

  const tokens: InlineToken[] = [];
  let cursor = 0;

  const pushText = (value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === "text") {
      prev.text += value;
    } else {
      tokens.push({ type: "text", text: value });
    }
  };

  while (cursor < input.length) {
    const ch = input[cursor];

    if (ch === "\\" && cursor + 1 < input.length) {
      pushText(input[cursor + 1] ?? "");
      cursor += 2;
      continue;
    }

    if (ch === "`") {
      const end = input.indexOf("`", cursor + 1);
      if (end !== -1) {
        tokens.push({ type: "code", text: input.slice(cursor + 1, end) });
        cursor = end + 1;
        continue;
      }
    }

    if (ch === "[") {
      const closeBracket = input.indexOf("]", cursor + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === "(") {
        const closeParen = input.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          const resolved = resolveMarkdownHref(
            input.slice(closeBracket + 2, closeParen)
          );
          tokens.push({
            type: "link",
            label: parseInlineTokens(input.slice(cursor + 1, closeBracket), depth + 1),
            href: resolved.href,
            isExternal: resolved.isExternal,
          });
          cursor = closeParen + 1;
          continue;
        }
      }
    }

    if (input.startsWith("**", cursor)) {
      const end = input.indexOf("**", cursor + 2);
      if (end !== -1) {
        tokens.push({
          type: "bold",
          children: parseInlineTokens(input.slice(cursor + 2, end), depth + 1),
        });
        cursor = end + 2;
        continue;
      }
    }

    if (ch === "*" && !input.startsWith("**", cursor)) {
      const end = input.indexOf("*", cursor + 1);
      if (end !== -1 && end > cursor + 1) {
        tokens.push({
          type: "italic",
          children: parseInlineTokens(input.slice(cursor + 1, end), depth + 1),
        });
        cursor = end + 1;
        continue;
      }
    }

    const nextMarker = findNextInlineMarker(input, cursor + 1);
    pushText(input.slice(cursor, nextMarker));
    cursor = nextMarker;
  }

  return tokens;
}
