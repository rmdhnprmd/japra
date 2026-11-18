import { Fragment } from "react";
import { HERO } from "../content/heroContent";
import { HeroScrollAnimator } from "../hero/HeroScrollAnimator";
import { HeroCoreBackground3D } from "../hero/HeroCoreBackground3D";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";
import { RollingLink } from "../primitives/RollingText";
import { SweepPillCta } from "../primitives/SweepPillCta";

function MaskedWords({
  text,
  introRole,
  indexed = false,
  nowrap = false,
}: {
  text: string;
  introRole: "rotator-word" | "soft-word";
  indexed?: boolean;
  nowrap?: boolean;
}) {
  const words = text.split(" ");
  const spanClass = nowrap
    ? "inline-block whitespace-nowrap align-bottom"
    : "inline-block align-bottom";

  return words.map((w, i) => (
    <Fragment key={`${w}-${i}`}>
      <span
        data-hero-word={indexed ? i : undefined}
        className={`intro-line-mask hero-exit-mask ${spanClass}`}
      >
        <span data-hero-exit={introRole} className={spanClass}>
          <span data-intro={introRole} className={spanClass}>
            {w}
          </span>
        </span>
      </span>
      {i < words.length - 1 ? " " : null}
    </Fragment>
  ));
}

/** Hero (PRD 11 §3.2). Server-rendered; entrance choreography runs via root-level HeroIntroAnimator. */
export function HeroSection() {
  return (
    <section
      id="hero-section"
      aria-labelledby="hero-title"
      data-scroll-theme="black"
      className="relative flex min-h-[100svh] flex-col overflow-x-clip bg-[var(--bridge-bg,var(--nc-bg))] pt-20 pb-6 text-[var(--nc-fg)] sm:pt-24 sm:pb-8 lg:pt-24 lg:pb-8 2xl:pt-[6.25rem] 2xl:pb-11"
    >
      <HeroScrollAnimator />
      <HeroCoreBackground3D />
      <div data-hero-grid className="bp-container relative z-10 flex flex-1 flex-col">
        <div
          data-hero-float="eyebrows"
          data-hero-cell="eyebrow"
          className="bp-border-t bp-border-l bp-border-r relative flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-8 sm:py-3.5"
        >
          <PixelXMarker corner="tl" />
          <PixelXMarker corner="tr" />
          <span className="intro-line-mask hero-exit-mask inline-block align-bottom font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
            <span data-hero-exit="eyebrow" className="inline-block align-bottom">
              <span data-intro="eyebrow" className="inline-block align-bottom">
                00 // UNIFIED ENTERPRISE CORE
              </span>
            </span>
          </span>
          <span className="intro-line-mask hero-exit-mask inline-block align-bottom font-mono text-[11px] uppercase tracking-[0.08em] text-accent">
            <span data-hero-exit="eyebrow" className="inline-block align-bottom">
              <span data-intro="eyebrow" className="inline-block align-bottom">
                MULTI-TENANT LEDGER ENGINE
              </span>
            </span>
          </span>
        </div>

        <BlueprintCell
          dataHeroCell="headline"
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          className="flex flex-1 flex-col justify-center px-5 py-8 sm:px-8 sm:py-10 lg:py-10 2xl:py-14"
        >
          <h1
            id="hero-title"
            className="display max-w-[28ch] uppercase tracking-[-0.03em] text-[var(--nc-strong)] max-sm:leading-[1.06]"
          >
            <span data-hero-float="rotator" className="block">
              <span data-intro="rotator-first" className="block">
                <MaskedWords
                  text={HERO.headline.strong}
                  introRole="rotator-word"
                  nowrap
                />
              </span>
            </span>
            <span
              data-hero-float="soft"
              className="mt-2.5 block font-medium text-muted max-sm:text-[0.72em] max-sm:leading-[1.18] sm:mt-1.5"
            >
              <MaskedWords
                text={HERO.headline.soft}
                introRole="soft-word"
                indexed
              />
            </span>
          </h1>
        </BlueprintCell>

        <div className="grid lg:grid-cols-12">
          <BlueprintCell
            dataHeroCell="subhead"
            borders={{ right: true, bottom: true, left: true }}
            nodes={["bl", "br"]}
            className="flex items-center px-5 py-6 sm:px-8 sm:py-7 lg:col-span-6 lg:py-7 2xl:col-span-7 2xl:py-9"
          >
            <PixelXMarker corner="tr" className="hidden lg:grid" />
            <div data-hero-float="subhead" className="hero-exit-mask">
              <div data-hero-exit="subhead">
                <p
                  data-intro="subhead"
                  className="max-w-[48rem] font-mono text-[0.875rem] leading-[1.68] text-muted sm:text-[0.9375rem]"
                >
                  {HERO.subheadline}
                </p>
              </div>
            </div>
          </BlueprintCell>

          <BlueprintCell
            dataHeroCell="cta"
            borders={{ right: true, bottom: true }}
            nodes={["br"]}
            className="flex items-center justify-center border-l bp-border-l px-5 py-6 sm:px-8 sm:py-7 lg:col-span-6 lg:border-l-0 lg:py-7 xl:justify-end 2xl:col-span-5 2xl:py-9"
          >
            <PixelXMarker corner="bl" className="lg:hidden" />
            <div
              data-hero-float="ctas"
              className="flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap xl:justify-end"
            >
              <span className="intro-line-mask hero-exit-mask hero-exit-mask--cta inline-flex max-sm:w-full">
                <span data-hero-exit="cta" className="inline-flex max-sm:w-full">
                  <span data-intro="cta-item" className="inline-flex max-sm:w-full">
                    <SweepPillCta
                      href={HERO.primaryCta.href}
                      label={HERO.primaryCta.label}
                      size="lg"
                      className="max-sm:w-full"
                    />
                  </span>
                </span>
              </span>
              <span className="intro-line-mask hero-exit-mask hero-exit-mask--cta inline-flex max-sm:w-full">
                <span data-hero-exit="cta" className="inline-flex max-sm:w-full">
                  <span data-intro="cta-item" className="inline-flex max-sm:w-full">
                    <RollingLink
                      href={HERO.secondaryCta.href}
                      label={HERO.secondaryCta.label}
                      className="btn btn-glass btn-lg rounded-md border border-dotted border-line font-mono text-[0.8125rem] uppercase tracking-[0.04em] max-sm:w-full"
                    />
                  </span>
                </span>
              </span>
            </div>
          </BlueprintCell>
        </div>

        <div data-hero-stage className="mt-8 hidden sm:mt-12 lg:mt-14">
          <div data-intro="stage-wrap">
            <div data-hero-panel className="hero-stage-panel">
              {/* Temporarily hidden while reworking HeroMotionGraphic */}
              {/* <HeroMotionGraphic /> */}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
