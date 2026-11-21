import { MODULES, MODULES_SECTION } from "../content/modulesContent";
import { BlueprintDitherBanner } from "../primitives/BlueprintDitherBanner";
import { BlueprintCell } from "../primitives/BlueprintGrid";
import { MaskedWordHeading } from "../primitives/MaskedWordHeading";
import { TelemetryCadenceStrip } from "../primitives/BlueprintSchematics";
import { ModulesAccordion } from "./ModulesAccordion";

/** Core modules suite in north.cloud Slate-Silver Swiss blueprint grid. */
export function ModulesSection() {
  return (
    <section id="modules" aria-labelledby="modules-title">
      <div aria-hidden="true" data-px-top-fade className="px-top-fade" />
      <div data-seam-modules-clip="" className="relative z-[1]">
        <div className="bp-container pb-12 sm:pb-16 lg:pb-20">
        {/* Sticky upper header & intro block: stays pinned in place while MOD_01..MOD_06 slide up over it */}
        <div
          data-modules-upper=""
          className="relative z-0 pt-[92px] sm:pt-24 motion-safe:sticky motion-safe:top-[var(--modules-upper-top,0px)]"
        >
        {/* Top Pixel-Art Dithered Cosmic Saturn Hero Banner */}
        <div data-modules-saturn="">
          <BlueprintCell
            borders={{ top: true, right: true, left: true }}
            nodes={["tl", "tr"]}
            className="overflow-hidden"
          >
            <BlueprintDitherBanner
              variant="saturn"
              className="h-[11rem] sm:h-[15rem] lg:h-[18rem]"
            />
          </BlueprintCell>
        </div>

        {/* Display Headline Cell */}
        <BlueprintCell
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"
        >
          <MaskedWordHeading
            id="modules-title"
            text={MODULES_SECTION.title}
            className="font-display max-w-[16ch] text-[clamp(2.4rem,6vw,5.25rem)] leading-[0.94] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
          />
        </BlueprintCell>

        {/* 2-Column Intro & Cadence Split */}
        <div className="grid md:grid-cols-2">
          <BlueprintCell
            borders={{ right: true, bottom: true, left: true }}
            nodes={["bl"]}
            className="flex flex-col justify-between p-5 sm:p-8 lg:p-10"
          >
            <p className="font-display max-w-[26ch] text-[clamp(1.25rem,2.1vw,1.75rem)] leading-[1.2] font-medium tracking-[-0.02em] text-[var(--nc-strong)]">
              Everything you need to run multi-branch retail, warehouse, and accounting operations.
            </p>
            <TelemetryCadenceStrip className="mt-8" />
          </BlueprintCell>

          <BlueprintCell
            borders={{ right: true, bottom: true }}
            nodes={["tr", "br"]}
            className="flex items-center border-l bp-border-l p-5 sm:p-8 md:border-l-0 lg:p-10"
          >
            <p className="font-mono max-w-[50ch] text-[0.875rem] leading-[1.7] text-[var(--nc-muted)]">
              {MODULES_SECTION.intro} Every cashier terminal, warehouse transfer, and approval threshold updates one ACID balance in real time—no overnight batch jobs.
            </p>
          </BlueprintCell>
        </div>
        </div>

        {/* 6-Module pxpush-style Sticky Stacked Blueprint Deck */}
        <ModulesAccordion modules={MODULES} />

        {/* Dithered Orbital / Vault Panels */}
        <div className="relative z-[1] grid bg-[var(--nc-bg)] bp-edge-bleed md:grid-cols-2">
          <BlueprintCell
            borders={{ right: true, bottom: true, left: true }}
            nodes={["bl", "br"]}
            className="flex flex-col justify-between p-5 sm:p-8"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-strong)] uppercase">
                72H OFFLINE PHASE LOCK
              </span>
              <span className="font-mono text-[11px] text-[var(--nc-muted)]">
                IndexedDB ↔ PostgreSQL 16
              </span>
            </div>
            <BlueprintDitherBanner
              variant="vault"
              className="mt-6 h-[9rem] bp-grid-box sm:h-[11rem]"
            />
          </BlueprintCell>

          <BlueprintCell
            borders={{ right: true, bottom: true }}
            nodes={["br"]}
            className="flex flex-col justify-between border-l bp-border-l p-5 sm:p-8 md:border-l-0"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-strong)] uppercase">
                {"<10MS POS BURST SPECTRUM"}
              </span>
              <span className="font-mono text-[11px] text-[var(--nc-muted)]">
                24 SoD Engine
              </span>
            </div>
            <BlueprintDitherBanner
              variant="orbital"
              className="mt-6 h-[9rem] bp-grid-box sm:h-[11rem]"
            />
          </BlueprintCell>
        </div>
        </div>
      </div>
    </section>
  );
}
