import { HERO } from "../content/heroContent";
import { HeroScrollAnimator } from "../hero/HeroScrollAnimator";
import { HeroCoreBackground3D } from "../hero/HeroCoreBackground3D";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";
import { ScrambleLink } from "../primitives/ScrambleLink";
import { SweepPillCta } from "../primitives/SweepPillCta";
import { HeroCtaSlot, MaskedWords } from "./hero/HeroTextSlots";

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
      <div
        data-hero-grid
        className="bp-container relative z-10 flex flex-1 flex-col"
      >
        <BlueprintCell
          dataHeroCell="headline"
          borders={{ top: true, right: true, left: true }}
          nodes={["tl", "tr"]}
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
              className="mt-2.5 block font-semibold text-muted max-sm:text-[0.72em] max-sm:leading-[1.18] sm:mt-1.5"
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
            nodes={[{ corner: "bl", mode: "corner-bl", className: "hidden lg:grid" }]}
            className="flex items-center px-5 py-6 sm:px-8 sm:py-7 max-lg:border-b-0 lg:col-span-6 lg:border-r-0 lg:py-7 2xl:col-span-7 2xl:py-9"
          >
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
            className="flex items-center justify-center bp-border-l px-5 py-6 sm:px-8 sm:py-7 lg:col-span-6 lg:border-l-0 lg:py-7 xl:justify-end 2xl:col-span-5 2xl:py-9"
          >
            <PixelXMarker corner="bl" className="lg:hidden" />
            <div
              data-hero-float="ctas"
              className="flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center xl:flex-nowrap xl:justify-end"
            >
              <HeroCtaSlot>
                <SweepPillCta
                  href={HERO.primaryCta.href}
                  label={HERO.primaryCta.label}
                  size="lg"
                  className="max-sm:w-full"
                />
              </HeroCtaSlot>
              <HeroCtaSlot>
                <ScrambleLink
                  href={HERO.secondaryCta.href}
                  label={HERO.secondaryCta.label}
                  cursorMode="morph"
                  className="btn btn-glass btn-lg rounded-md border border-solid border-line font-mono text-[0.8125rem] uppercase tracking-[0.04em] max-sm:w-full"
                />
              </HeroCtaSlot>
            </div>
          </BlueprintCell>
        </div>

        <div data-hero-stage className="mt-8 hidden sm:mt-12 lg:mt-14">
          <div data-intro="stage-wrap">
            <div data-hero-panel className="hero-stage-panel" />
          </div>
        </div>
      </div>
    </section>
  );
}
