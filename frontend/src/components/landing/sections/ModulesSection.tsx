import { cn } from "@/lib/utils";
import { MODULES, MODULES_SECTION } from "../content/modulesContent";
import { BlueprintDitherBanner } from "../primitives/BlueprintDitherBanner";
import { BlueprintCell } from "../primitives/BlueprintGrid";
import { BlueprintLavenderInterlude } from "../primitives/BlueprintLavenderInterlude";
import {
  DualPhaseWaveRuler,
  HudSpectrumFrame,
  TelemetryCadenceStrip,
} from "../primitives/BlueprintSchematics";

/** Asymmetric Swiss blueprint spans across the 6-column desktop grid. */
const SPAN = [
  "lg:col-span-4",
  "lg:col-span-2",
  "lg:col-span-2",
  "lg:col-span-4",
  "lg:col-span-3",
  "lg:col-span-3",
] as const;

const LEDGER_READOUT = (
  <div aria-hidden="true" className="mt-7 grid grid-cols-2 gap-3 text-sm">
    {[
      ["DR", "Debit total", "100%"],
      ["CR", "Credit total", "100%"],
    ].map(([code, label, value]) => (
      <div key={code} className="bg-[#121314] p-3.5 text-[#f8fcfd]">
        <p className="font-mono text-[11px] tracking-[0.1em] text-[#afb8c2] uppercase">
          {code} · {label}
        </p>
        <div className="mt-2.5 h-1.5 w-full bg-[#26292e]">
          <span className="block h-full w-full bg-[#d591fe]" />
        </div>
        <p className="font-mono tabular mt-2.5 text-xl font-semibold text-[#d591fe]">
          {value}
        </p>
      </div>
    ))}
  </div>
);

const BI_READOUT = (
  <div
    aria-hidden="true"
    className="mt-7 flex h-24 items-end gap-1.5 bg-[#121314] p-3.5"
  >
    {[38, 52, 46, 64, 58, 72, 88].map((height, idx) => (
      <span
        key={idx}
        className="flex-1 bg-[#d591fe]"
        style={{ height: `${height}%`, opacity: idx === 6 ? 1 : 0.38 + idx * 0.08 }}
      />
    ))}
  </div>
);

/** Core modules suite in north.cloud Slate-Silver Swiss blueprint grid + Lavender scanline bridge. */
export function ModulesSection() {
  return (
    <section id="modules" aria-labelledby="modules-title">
      <div aria-hidden="true" data-px-top-fade className="px-top-fade" />
      <div className="bp-container pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20">
        {/* Top Pixel-Art Dithered 3D Hero Banner */}
        <BlueprintCell
          borders={{ top: true, right: true, left: true }}
          nodes={["tl", "tr"]}
          dataWipe="banner"
          className="overflow-hidden"
        >
          <BlueprintDitherBanner
            variant="polyhedron"
            caption="FIG 01 · UNIFIED LEDGER POLYHEDRON"
            className="h-[11rem] sm:h-[15rem] lg:h-[18rem]"
          />
        </BlueprintCell>

        {/* Display Headline Cell */}
        <BlueprintCell
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          dataWipe="header"
          className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"
        >
          <p className="font-mono text-xs tracking-[0.14em] text-[var(--nc-muted)] uppercase">
            01 // PLATFORM CAPABILITIES & MODULES
          </p>
          <h2
            id="modules-title"
            data-reveal
            className="font-display mt-4 max-w-[16ch] text-[clamp(2.4rem,6vw,5.25rem)] leading-[0.94] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
          >
            {MODULES_SECTION.title}
          </h2>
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
              {MODULES_SECTION.intro} Every POS terminal, warehouse stock transfer, and approval threshold shares the exact same ACID journal without overnight batch jobs.
            </p>
          </BlueprintCell>
        </div>

        {/* 6-Module Zero-Gap Blueprint Grid */}
        <ul className="grid pt-px pl-px md:grid-cols-2 lg:grid-cols-6">
          {MODULES.map((m, i) => (
            <BlueprintCell
              key={m.code}
              as="li"
              borders={{
                top: true,
                right: true,
                bottom: true,
                left: true,
              }}
              nodes={i % 2 === 0 ? ["bl", "br"] : ["br"]}
              className={cn(
                "group -mt-px -ml-px flex flex-col justify-between p-5 transition-colors duration-200 hover:bg-[#d591fe]/16 sm:p-7 lg:p-8",
                SPAN[i],
                (i === 0 || i === 3) && "md:col-span-2",
              )}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono bg-[#121314] px-2.5 py-1 text-[11px] font-medium tracking-[0.12em] text-[#d591fe] uppercase">
                    {m.code}
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-[var(--nc-muted)] uppercase">
                    {m.tint} layer
                  </span>
                </div>

                <h3 className="font-display mt-6 text-[1.375rem] leading-[1.18] font-semibold tracking-[-0.025em] text-[var(--nc-strong)] sm:text-[1.5rem]">
                  {m.title}
                </h3>

                <p className="font-mono mt-3 max-w-[48ch] text-[0.8125rem] leading-[1.68] text-[var(--nc-muted)]">
                  {m.body}
                </p>

                {i === 0 ? LEDGER_READOUT : null}
                {i === 3 ? BI_READOUT : null}
              </div>

              <p className="font-mono mt-8 border-t border-dotted border-[var(--nc-border)] pt-3.5 text-[11.5px] font-medium tracking-[0.06em] text-[var(--nc-strong)] uppercase">
                {m.metric}
              </p>
            </BlueprintCell>
          ))}
        </ul>

        {/* Technical Schematics & Dithered Orbital / Vault Panels */}
        <div className="grid md:grid-cols-2">
          <BlueprintCell
            borders={{ right: true, bottom: true, left: true }}
            nodes={["bl", "br"]}
            className="flex flex-col justify-between p-5 sm:p-8"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-strong)] uppercase">
                  72H OFFLINE PHASE LOCK
                </span>
                <span className="font-mono text-[11px] text-[var(--nc-muted)]">
                  IndexedDB ↔ PostgreSQL 16
                </span>
              </div>
              <DualPhaseWaveRuler className="mt-4" />
            </div>
            <BlueprintDitherBanner
              variant="vault"
              caption="FIG 02 · IDEMPOTENCY VAULT"
              className="mt-6 h-[9rem] bp-grid-box sm:h-[11rem]"
            />
          </BlueprintCell>

          <BlueprintCell
            borders={{ right: true, bottom: true }}
            nodes={["br"]}
            className="flex flex-col justify-between border-l bp-border-l p-5 sm:p-8 md:border-l-0"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-strong)] uppercase">
                  {"<10MS POS BURST SPECTRUM"}
                </span>
                <span className="font-mono text-[11px] text-[var(--nc-muted)]">
                  24 SoD Engine
                </span>
              </div>
              <HudSpectrumFrame className="mt-4" />
            </div>
            <BlueprintDitherBanner
              variant="orbital"
              caption="FIG 03 · MULTI-BRANCH ORBIT"
              className="mt-6 h-[9rem] bp-grid-box sm:h-[11rem]"
            />
          </BlueprintCell>
        </div>
      </div>

      {/* Nebula Lavender Scanline Bridge into Architecture */}
      <BlueprintLavenderInterlude />
    </section>
  );
}
