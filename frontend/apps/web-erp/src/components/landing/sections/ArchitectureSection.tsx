import { ARCHITECTURE } from "../content/architectureContent";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";
import { ArchitectureInteractiveStage } from "./architecture/ArchitectureInteractiveStage";

/**
 * Architecture visualiser in north.cloud Slate-Silver Swiss dotted grid
 * pairing a pinned Three.js 4-layer isometric stack with accordion step rows.
 */
export function ArchitectureSection() {
  return (
    <section
      id="architecture"
      aria-labelledby="arch-title"
      className="seam-arch-section pt-[88px] pb-8 sm:pt-[90px] sm:pb-10 lg:pt-[72px] lg:pb-12"
    >
      <div data-seam-arch-clip="" className="relative">
        <div className="bp-container">
          <div id="architecture-pin">
            {/* Display Header Cell */}
            <BlueprintCell
              borders={{ top: true, right: true, bottom: true, left: true }}
              nodes={[
                "tl",
                "tr",
                { corner: "bl", mode: "tee-right" },
                { corner: "br", mode: "tee-left" },
              ]}
              className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-6"
            >
              <h2
                id="arch-title"
                data-reveal
                className="font-display max-w-[18ch] text-[clamp(2.25rem,5.4vw,4.75rem)] leading-[0.96] font-bold tracking-[-0.035em] text-[var(--nc-strong)] uppercase lg:max-w-[26ch] lg:text-[clamp(2.1rem,3.4vw,3.5rem)]"
              >
                {ARCHITECTURE.title}
              </h2>
            </BlueprintCell>

            {/* 2-Column Editorial Intro Split */}
            <div className="grid md:grid-cols-2">
              <BlueprintCell
                borders={{ right: true, bottom: true, left: true }}
                nodes={[{ corner: "bl", mode: "tee-right" }]}
                className="p-5 sm:p-8 lg:px-8 lg:py-5"
              >
                <PixelXMarker
                  corner="tr"
                  mode="tee-down"
                  className="hidden md:grid"
                />
                <PixelXMarker
                  corner="br"
                  mode="tee-up"
                  className="hidden md:grid lg:hidden"
                />
                <PixelXMarker
                  corner="br"
                  mode="cross"
                  className="hidden lg:grid"
                />
                <p className="font-display max-w-[26ch] text-[clamp(1.15rem,1.9vw,1.5rem)] leading-[1.24] font-medium tracking-[-0.02em] text-[var(--nc-strong)]">
                  Three deterministic layers from cashier tap to executive P&L.
                </p>
              </BlueprintCell>
              <BlueprintCell
                borders={{ right: true, bottom: true }}
                nodes={[
                  { corner: "tr", mode: "tee-left" },
                  { corner: "br", mode: "tee-left" },
                ]}
                className="flex items-center bp-border-l p-5 sm:p-8 md:border-l-0 lg:px-8 lg:py-5"
              >
                <PixelXMarker
                  corner="bl"
                  mode="tee-right"
                  className="md:hidden"
                />
                <p className="font-mono max-w-[52ch] text-[0.875rem] leading-[1.7] text-[var(--nc-muted)]">
                  {ARCHITECTURE.intro}
                </p>
              </BlueprintCell>
            </div>

            {/* Interactive Pinned Three.js Stack + Dotted Accordion Rows */}
            <ArchitectureInteractiveStage />
          </div>
        </div>
      </div>
    </section>
  );
}
