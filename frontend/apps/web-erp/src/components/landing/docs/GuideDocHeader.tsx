"use client";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import { ScrambleLink } from "@/components/landing/primitives/ScrambleLink";
import type { AppTarget } from "@/lib/docs/catalog";
import type { PlanBadgeTier } from "@/lib/docs/plans";

import { DocsLanguageToggle } from "./DocsLanguageToggle";
import { useDocsLocale } from "./DocsLocaleProvider";
import { ArrowLeftIcon, ArrowRightIcon } from "./GuideIcons";
import { PlanTierBadge } from "./PlanTierBadge";

interface GuideDocHeaderProps {
  title: string;
  description: string;
  code: string;
  categoryLabel: string;
  appTarget?: AppTarget;
  minPlan?: PlanBadgeTier;
  planExtras?: readonly PlanBadgeTier[];
  planSummary?: string;
  readingMinutes?: number;
  breadcrumbs?: readonly { label: string; href?: string }[];
  backHref?: string;
  backLabel?: string;
}

export function GuideDocHeader({
  title,
  description,
  code,
  categoryLabel,
  appTarget,
  minPlan,
  planExtras,
  planSummary,
  readingMinutes,
  breadcrumbs,
  backHref,
  backLabel,
}: GuideDocHeaderProps) {
  const { copy } = useDocsLocale();
  const hasBreadcrumbs = Boolean(breadcrumbs && breadcrumbs.length > 0);
  const resolvedBackLabel = backLabel ?? copy.header.defaultBackLabel;

  return (
    <div className="bp-container">
      <BlueprintCell
        borders={{ top: true, right: true, bottom: true, left: true }}
        nodes={["tl", "tr", "bl", "br"]}
        className="relative bg-[#121314]"
      >
        <nav
          aria-label={copy.header.breadcrumbAria}
          data-ptx-sub=""
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(175,184,194,0.22)] px-6 py-3 sm:px-8 lg:px-10"
        >
          {hasBreadcrumbs && breadcrumbs ? (
            <ol className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.06em] uppercase text-[#afb8c2]">
              {breadcrumbs.map((crumb, index) => (
                <li
                  key={`${crumb.label}-${index}`}
                  className="flex items-center gap-2"
                >
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-[#afb8c2]/45">
                      /
                    </span>
                  ) : null}
                  {crumb.href ? (
                    <ScrambleLink
                      useNextLink
                      href={crumb.href}
                      label={crumb.label}
                      cursorMode="morph"
                      className="rounded-xs px-1 -mx-1 transition-colors hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
                    />
                  ) : (
                    <span className="text-[#f8fcfd]">{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <span className="font-mono text-[11px] tracking-[0.08em] uppercase text-[#afb8c2]">
              {copy.header.utilityLabel}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-4">
            {backHref ? (
              <ScrambleLink
                useNextLink
                href={backHref}
                label={resolvedBackLabel}
                cursorMode="morph"
                className="inline-flex items-center gap-1.5 rounded-xs px-1.5 py-0.5 font-mono text-[11px] tracking-[0.06em] uppercase text-[#afb8c2] transition-colors hover:text-[#d591fe] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
              >
                <ArrowLeftIcon className="order-first h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
              </ScrambleLink>
            ) : null}

            <DocsLanguageToggle />
          </div>
        </nav>

        <div className="px-6 py-10 sm:px-8 sm:py-12 lg:px-10 lg:py-14">
          <h1
            id="docs-title"
            className="max-w-[24ch] text-balance text-[#f8fcfd] uppercase"
            style={{
              fontFamily: "var(--app-font-display)",
              fontSize: "clamp(2rem, 4.1vw, 3.65rem)",
              fontWeight: 500,
              lineHeight: 1.04,
              letterSpacing: "-0.025em",
            }}
          >
            {title}
          </h1>

          <p
            data-ptx-sub=""
            className="mt-5 max-w-[64ch] text-[15px] leading-[1.68] text-[#afb8c2] sm:text-base"
          >
            {description}
          </p>

          <dl
            data-ptx-sub=""
            className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-[rgba(175,184,194,0.2)] pt-5 font-mono text-[11px] tracking-[0.06em] uppercase"
          >
            <div className="flex items-center gap-2.5">
              <dt className="text-[#afb8c2]/65">{copy.header.chapterLabel}</dt>
              <dd className="tabular-nums border border-[rgba(175,184,194,0.3)] px-2 py-0.5 text-[#f8fcfd]">
                {code}
              </dd>
            </div>

            <div className="flex items-center gap-2.5">
              <dt className="text-[#afb8c2]/65">{copy.header.categoryLabel}</dt>
              <dd className="text-[#f8fcfd]">{categoryLabel}</dd>
            </div>

            {appTarget ? (
              <div className="flex items-center gap-2.5">
                <dt className="text-[#afb8c2]/65">{copy.header.appLabel}</dt>
                <dd className="border border-[#d591fe]/40 bg-[#d591fe]/12 px-2 py-0.5 text-[#d591fe]">
                  {appTarget}
                </dd>
              </div>
            ) : null}

            {minPlan ? (
              <div className="flex flex-wrap items-center gap-2">
                <dt className="text-[#afb8c2]/65">{copy.header.planLabel}</dt>
                <dd className="flex flex-wrap items-center gap-1.5">
                  <PlanTierBadge tier={minPlan} surface="dark" />
                  {planExtras?.map((extraTier) => (
                    <PlanTierBadge
                      key={extraTier}
                      tier={extraTier}
                      surface="dark"
                      prefixPlus
                    />
                  ))}
                </dd>
              </div>
            ) : null}

            {typeof readingMinutes === "number" ? (
              <div className="flex items-center gap-2.5">
                <dt className="text-[#afb8c2]/65">{copy.header.readTimeLabel}</dt>
                <dd className="tabular-nums text-[#f8fcfd]">
                  ~{readingMinutes} {copy.header.minUnit}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {planSummary ? (
          <div className="flex flex-col gap-3 border-t border-[rgba(175,184,194,0.18)] bg-[#16181b]/70 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <p className="text-[13px] leading-relaxed text-[#afb8c2]">
              {planSummary}
            </p>
            <ScrambleLink
              useNextLink
              href="/#pricing"
              label={copy.header.comparePlansCta}
              cursorMode="morph"
              className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] tracking-[0.06em] uppercase text-[#d591fe] transition-colors hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
            >
              <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </ScrambleLink>
          </div>
        ) : null}
      </BlueprintCell>
    </div>
  );
}
