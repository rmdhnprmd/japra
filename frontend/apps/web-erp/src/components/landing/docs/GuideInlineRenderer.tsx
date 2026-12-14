import { Fragment } from "react";
import Link from "next/link";

import { inlineTokensToPlainText } from "@/lib/docs/inlineParser";
import { parseInlinePlanBadge } from "@/lib/docs/plans";
import {
  DEFAULT_DOCS_LOCALE,
  type DocsLocale,
  type InlineToken,
} from "@/lib/docs/types";

import { PlanTierBadge } from "./PlanTierBadge";

export function GuideInlineRenderer({
  tokens,
  locale = DEFAULT_DOCS_LOCALE,
}: {
  tokens: readonly InlineToken[];
  locale?: DocsLocale;
}) {
  return (
    <>
      {tokens.map((token, index) => {
        if (token.type === "text") {
          return <Fragment key={index}>{token.text}</Fragment>;
        }

        if (token.type === "code") {
          return (
            <code
              key={index}
              className="rounded-[2px] border border-[#121314]/15 bg-[#121314]/[0.07] px-1.5 py-0.5 font-mono text-[0.86em] text-[#121314]"
            >
              {token.text}
            </code>
          );
        }

        if (token.type === "bold") {
          return (
            <strong key={index} className="font-semibold text-[#121314]">
              <GuideInlineRenderer tokens={token.children} locale={locale} />
            </strong>
          );
        }

        if (token.type === "italic") {
          const plain = inlineTokensToPlainText(token.children);
          const planBadge = parseInlinePlanBadge(plain);
          if (planBadge) {
            return (
              <PlanTierBadge
                key={index}
                tier={planBadge.tier}
                addonPrefix={planBadge.isAddon}
                size="xs"
                surface="light"
                locale={locale}
              />
            );
          }

          return (
            <em key={index} className="italic text-[#121314]/90">
              <GuideInlineRenderer tokens={token.children} locale={locale} />
            </em>
          );
        }

        if (token.isExternal) {
          return (
            <a
              key={index}
              href={token.href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#121314] underline decoration-[#121314]/45 underline-offset-4 transition-colors hover:decoration-[#121314] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314]"
            >
              <GuideInlineRenderer tokens={token.label} locale={locale} />
            </a>
          );
        }

        return (
          <Link
            key={index}
            href={token.href}
            className="font-medium text-[#121314] underline decoration-[#121314]/45 underline-offset-4 transition-colors hover:decoration-[#121314] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314]"
          >
            <GuideInlineRenderer tokens={token.label} locale={locale} />
          </Link>
        );
      })}
    </>
  );
}
