/**
 * Public facade for docs markdown parsing and content loading.
 * Implementation is split into focused modules under `./types`, `./inlineParser`,
 * `./mermaidParser`, `./blockParsers`, and `./repository`.
 */
export {
  parseMarkdownDocument,
  sanitizePublicMarkdown,
} from "./blockParsers";
export { parseInlineTokens } from "./inlineParser";
export { parseMermaidFlowchart } from "./mermaidParser";
export {
  getAllSearchEntries,
  getHubAccessMatrix,
  loadDocByFilename,
} from "./repository";
export {
  DEFAULT_DOCS_LOCALE,
  DOCS_LOCALES,
  mapDocsLocales,
} from "./types";
export type {
  AccessMatrixData,
  CalloutVariant,
  DocBlock,
  DocHeading,
  DocsLocale,
  FlowEdge,
  FlowNode,
  GuideSearchEntry,
  InlineToken,
  ListBlock,
  ListItem,
  LocalizedValue,
  ParsedDocument,
  TableAlignment,
} from "./types";
