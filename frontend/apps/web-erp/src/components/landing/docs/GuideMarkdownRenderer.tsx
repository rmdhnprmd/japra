import type { ReactNode } from "react";

import {
  DEFAULT_DOCS_LOCALE,
  type DocBlock,
  type DocsLocale,
  type ListBlock,
  type TableAlignment,
} from "@/lib/docs/types";

import { BlueprintFlowDiagram } from "./BlueprintFlowDiagram";
import { GuideCallout } from "./GuideCallout";
import { GuideFaqAccordion, type FaqAccordionItem } from "./GuideFaqAccordion";
import { GuideInlineRenderer } from "./GuideInlineRenderer";

interface GuideMarkdownRendererProps {
  blocks: readonly DocBlock[];
  isFaq?: boolean;
  locale?: DocsLocale;
}

const ALIGNMENT_CLASSES: Record<TableAlignment, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function renderListBlock(
  block: ListBlock,
  keyPrefix: string,
  nested = false,
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
) {
  const Tag = block.ordered ? "ol" : "ul";
  const markerStyle = block.ordered
    ? "list-decimal pl-5 marker:font-mono marker:text-[0.85em] marker:text-[#2c3239]"
    : "list-disc pl-5 marker:text-[#121314]/65";

  return (
    <Tag
      key={keyPrefix}
      className={`${markerStyle} ${
        nested ? "mt-2 space-y-1.5" : "my-4 space-y-2.5"
      } text-[15px] leading-[1.68] text-[#121314]/90 sm:text-[15.5px]`}
    >
      {block.items.map((item, idx) => (
        <li key={`${keyPrefix}-${idx}`} className="pl-1">
          <GuideInlineRenderer tokens={item.inlines} locale={locale} />
          {item.children.map((child, childIdx) =>
            renderListBlock(child, `${keyPrefix}-${idx}-${childIdx}`, true, locale)
          )}
        </li>
      ))}
    </Tag>
  );
}

function renderTableBlock(
  block: Extract<DocBlock, { type: "table" }>,
  key: string,
  locale: DocsLocale = DEFAULT_DOCS_LOCALE
) {
  return (
    <div
      key={key}
      className="my-6 overflow-x-auto border border-[#121314]/25 bg-[#f8fcfd]/40"
    >
      <table className="w-full min-w-[30rem] border-collapse text-left text-[14px] leading-[1.5]">
        <thead>
          <tr className="border-b border-[#121314]/25 bg-[#121314] text-[#f8fcfd]">
            {block.headers.map((headerCell, hIdx) => {
              const align = block.alignments[hIdx] ?? "left";
              return (
                <th
                  key={`${key}-th-${hIdx}`}
                  scope="col"
                  className={`px-4 py-3 font-mono text-[11px] font-medium tracking-[0.06em] uppercase ${ALIGNMENT_CLASSES[align]}`}
                >
                  <GuideInlineRenderer tokens={headerCell} locale={locale} />
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#121314]/15">
          {block.rows.map((row, rIdx) => (
            <tr
              key={`${key}-tr-${rIdx}`}
              className="transition-colors hover:bg-[#121314]/[0.03]"
            >
              {row.map((cell, cIdx) => {
                const align = block.alignments[cIdx] ?? "left";
                return (
                  <td
                    key={`${key}-td-${rIdx}-${cIdx}`}
                    className={`px-4 py-3 align-top text-[#121314]/92 ${
                      cIdx === 0 ? "font-medium text-[#121314]" : ""
                    } ${ALIGNMENT_CLASSES[align]}`}
                  >
                    <GuideInlineRenderer tokens={cell} locale={locale} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function isLevel2Heading(block?: DocBlock): boolean {
  return block?.type === "heading" && block.level === 2;
}

function renderStandardBlock(
  block: DocBlock,
  key: string,
  locale: DocsLocale
): ReactNode {
  switch (block.type) {
    case "heading":
      if (block.level === 2) {
        return (
          <h2
            key={key}
            id={block.id}
            className="mt-10 mb-4 scroll-mt-28 border-t border-[#121314]/20 pt-7 text-balance text-[#121314] first:mt-0 first:border-t-0 first:pt-0"
            style={{
              fontFamily: "var(--app-font-display)",
              fontSize: "clamp(1.4rem, 2.2vw, 1.85rem)",
              fontWeight: 500,
              lineHeight: 1.18,
              letterSpacing: "-0.02em",
            }}
          >
            {block.text}
          </h2>
        );
      }

      return (
        <h3
          key={key}
          id={block.id}
          className="mt-8 mb-3 scroll-mt-28 text-balance text-[1.125rem] font-semibold leading-snug text-[#121314] sm:text-[1.2rem]"
        >
          <GuideInlineRenderer tokens={block.inlines} locale={locale} />
        </h3>
      );

    case "paragraph":
      return (
        <p
          key={key}
          className="my-4 text-[15px] leading-[1.7] text-[#121314]/92 sm:text-[15.5px]"
        >
          <GuideInlineRenderer tokens={block.inlines} locale={locale} />
        </p>
      );

    case "list":
      return renderListBlock(block, key, false, locale);

    case "callout":
      return (
        <GuideCallout key={key} variant={block.variant} title={block.title}>
          <div className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            {block.blocks.map((innerBlock, bIdx) =>
              renderStandardBlock(innerBlock, `${key}-b-${bIdx}`, locale)
            )}
          </div>
        </GuideCallout>
      );

    case "table":
      return renderTableBlock(block, key, locale);

    case "code":
      return (
        <div
          key={key}
          className="my-6 overflow-x-auto border border-[#121314]/25 bg-[#121314] text-[#f8fcfd]"
        >
          <div className="border-b border-[rgba(175,184,194,0.2)] px-4 py-2 font-mono text-[10px] tracking-[0.08em] uppercase text-[#afb8c2]">
            {block.language}
          </div>
          <pre className="p-4 font-mono text-[13px] leading-[1.6] text-[#f8fcfd]">
            <code>{block.code}</code>
          </pre>
        </div>
      );

    case "flowDiagram":
      return (
        <BlueprintFlowDiagram
          key={key}
          nodes={block.nodes}
          edges={block.edges}
          locale={locale}
        />
      );

    case "hr":
      return (
        <hr key={key} className="my-9 border-0 border-t border-[#121314]/20" />
      );
  }
}

/**
 * Groups FAQ `h3` subsections under each `h2` / `hr` boundary into interactive
 * `GuideFaqAccordion` clusters while keeping intro & heading blocks intact.
 */
function buildFaqNodes(
  blocks: readonly DocBlock[],
  locale: DocsLocale
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let currentFaqGroup: FaqAccordionItem[] = [];
  let accordionCount = 0;
  let activeQuestion: { id: string; text: string; blocks: DocBlock[] } | null =
    null;

  const flushQuestion = (idxPrefix: string) => {
    if (!activeQuestion) return;
    currentFaqGroup.push({
      id: activeQuestion.id,
      question: activeQuestion.text,
      body: (
        <>
          {activeQuestion.blocks.map((innerBlock, innerIdx) =>
            renderStandardBlock(innerBlock, `${idxPrefix}-${innerIdx}`, locale)
          )}
        </>
      ),
    });
    activeQuestion = null;
  };

  const flushFaqGroup = (groupIdx: number) => {
    if (currentFaqGroup.length === 0) return;
    const defaultOpenFirst = accordionCount === 0;
    accordionCount += 1;
    nodes.push(
      <GuideFaqAccordion
        key={`${locale}-faq-grp-${groupIdx}`}
        items={currentFaqGroup}
        defaultOpenFirst={defaultOpenFirst}
      />
    );
    currentFaqGroup = [];
  };

  blocks.forEach((block, index) => {
    if (block.type === "heading" && block.level === 2) {
      flushQuestion(`q-${index}`);
      flushFaqGroup(index);
      nodes.push(renderStandardBlock(block, `h2-${index}`, locale));
      return;
    }

    if (block.type === "heading" && block.level === 3) {
      flushQuestion(`q-${index}`);
      activeQuestion = { id: block.id, text: block.text, blocks: [] };
      return;
    }

    if (block.type === "hr") {
      flushQuestion(`q-${index}`);
      flushFaqGroup(index);
      if (!isLevel2Heading(blocks[index + 1])) {
        nodes.push(renderStandardBlock(block, `hr-${index}`, locale));
      }
      return;
    }

    if (activeQuestion) {
      activeQuestion.blocks.push(block);
    } else {
      nodes.push(renderStandardBlock(block, `pre-${index}`, locale));
    }
  });

  flushQuestion("q-end");
  flushFaqGroup(blocks.length + 1);
  return nodes;
}

export function GuideMarkdownRenderer({
  blocks,
  isFaq = false,
  locale = DEFAULT_DOCS_LOCALE,
}: GuideMarkdownRendererProps) {
  const renderedBlocks = isFaq
    ? buildFaqNodes(blocks, locale)
    : blocks
        .filter(
          (block, index) =>
            !(block.type === "hr" && isLevel2Heading(blocks[index + 1]))
        )
        .map((block, index) =>
          renderStandardBlock(block, `${locale}-blk-${index}`, locale)
        );

  return <div className="w-full">{renderedBlocks}</div>;
}
