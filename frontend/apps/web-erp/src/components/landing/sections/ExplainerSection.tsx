import { EXPLAINER } from "../content/explainerContent";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";
import { ScrambleLink } from "../primitives/ScrambleLink";
import { ExplainerComparison } from "./explainer/ExplainerComparison";
import { UnifiedMacbook3D } from "./explainer/UnifiedMacbook3D";

/** Problem vs Solution in north.cloud Obsidian Black split blueprint grid. */
export function ExplainerSection() {
  return (
    <section
      id="explainer"
      data-scroll-theme="black"
      aria-labelledby="explainer-title"
      className="north-explainer-reveal relative z-10 pt-12 pb-12 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20"
    >
      <div className="bp-container">
        {/* Top Split: Left Display Statement | Right Interactive Stat + 2-Col Metrics */}
        <div className="grid lg:grid-cols-2">
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={[
              "tl",
              { corner: "tr", mode: "corner-tr", className: "lg:hidden" },
              { corner: "tr", mode: "tee-down", className: "hidden lg:grid" },
              { corner: "bl", mode: "tee-right" },
              { corner: "br", mode: "tee-left", className: "lg:hidden" },
              { corner: "br", mode: "cross", className: "hidden lg:grid" },
            ]}
            className="flex min-h-[24rem] flex-col justify-between p-6 sm:p-8 lg:min-h-[34rem] lg:p-12"
          >
            <h2
              id="explainer-title"
              data-reveal
              className="font-display max-w-[15ch] text-[clamp(2.25rem,4.6vw,4.25rem)] leading-[0.94] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
            >
              {EXPLAINER.title}
            </h2>

            <p className="font-display mt-16 text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-[1.3] font-normal tracking-[-0.015em] text-[var(--nc-fg)]">
              {EXPLAINER.runOnLine}
            </p>
          </BlueprintCell>

          <ExplainerComparison />
        </div>

        {/* Bottom Split: Left Lead Statement | Right Modules Callout + 3D Studio MacBook */}
        <div className="grid lg:grid-cols-2">
          <BlueprintCell
            borders={{ right: true, bottom: true, left: true }}
            nodes={[
              { corner: "bl", mode: "tee-right", className: "lg:hidden" },
              { corner: "bl", mode: "corner-bl", className: "hidden lg:grid" },
              { corner: "br", mode: "tee-left", className: "lg:hidden" },
              { corner: "br", mode: "tee-up", className: "hidden lg:grid" },
            ]}
            className="p-6 sm:p-8 lg:p-12"
          >
            <p className="font-display max-w-[34ch] text-[clamp(1.125rem,1.65vw,1.375rem)] leading-[1.38] font-normal tracking-[-0.015em] text-[var(--nc-fg)]">
              {EXPLAINER.bottomLead}
            </p>
          </BlueprintCell>

          <BlueprintCell
            borders={{ right: true, bottom: true }}
            nodes={["br"]}
            className="bp-border-l p-6 sm:p-8 lg:border-l-0 lg:p-10 xl:p-12"
          >
            <PixelXMarker corner="bl" className="lg:hidden" />
            <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center sm:gap-4 xl:gap-6">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-[1.25rem] leading-[1.2] font-medium tracking-[-0.015em] text-[var(--nc-fg)]">
                  {EXPLAINER.modulesCallout.title}
                </h3>
                <p className="font-mono mt-4 text-xs font-medium text-[var(--nc-fg)]">
                  {EXPLAINER.modulesCallout.subtitle}
                </p>
                <p className="font-mono mt-2.5 max-w-[40ch] text-xs leading-[1.68] text-[var(--nc-muted)]">
                  {EXPLAINER.modulesCallout.body}
                </p>
                <ScrambleLink
                  href={EXPLAINER.modulesCallout.cta.href}
                  label={EXPLAINER.modulesCallout.cta.label}
                  cursorMode="morph"
                  className="mt-6 inline-flex min-h-10 items-center justify-center rounded-full border border-solid border-[var(--nc-border)] px-5 py-2 font-mono text-xs font-medium text-[var(--nc-strong)] transition-colors hover:border-[var(--nc-strong)] hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d591fe]"
                />
              </div>

              <UnifiedMacbook3D />
            </div>
          </BlueprintCell>
        </div>
      </div>
    </section>
  );
}
