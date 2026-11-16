import { Heart } from "lucide-react";
import { FOOTER } from "../content/navigation";
import { PixelXMarker } from "../primitives/BlueprintGrid";
import { LogoMark } from "../primitives/primitives";
import { RollingLink } from "../primitives/RollingText";

/** Global footer in north.cloud Nebula Lavender world (PRD 11 §3.10). */
export function LandingFooter() {
  return (
    <footer
      data-scroll-theme="nebula-light"
      data-nav-light-zone
      style={{
        ["--text" as string]: "#121314",
        ["--muted" as string]: "#26292e",
        ["--border" as string]: "rgba(18, 19, 20, 0.32)",
      }}
      className="cv-section relative overflow-hidden border-t border-dotted border-[#121314]/35 bg-[#d591fe] text-[#121314]"
    >
      <div className="bp-container pt-10 pb-6 lg:pt-14">
        {/* 4-Column Swiss Dotted Sitemap Grid */}
        <div className="grid border-t border-l border-dotted border-[#121314]/35 md:grid-cols-12">
          {/* Col 1: Brand Blueprint Block */}
          <div className="relative flex flex-col justify-between border-r border-b border-dotted border-[#121314]/35 p-6 sm:p-8 md:col-span-4">
            <PixelXMarker corner="tl" />
            <PixelXMarker corner="bl" />
            <div>
              <div className="flex items-center gap-3">
                <span className="inline-flex rounded-sm bg-[#121314] p-1">
                  <LogoMark className="size-7" />
                </span>
                <div>
                  <p className="font-display text-[1rem] font-semibold uppercase tracking-[0.04em] text-[#121314]">
                    Japra Technologies
                  </p>
                  <p className="font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#26292e]">
                    PT Japra Solusi Teknologi
                  </p>
                </div>
              </div>
              <p className="mt-5 max-w-[32ch] font-mono text-[0.84375rem] leading-relaxed text-[#26292e]">
                {FOOTER.greeting}
              </p>
            </div>
          </div>

          {/* Col 2: Ecosystem */}
          <div className="relative border-r border-b border-dotted border-[#121314]/35 p-6 sm:p-8 md:col-span-3">
            <PixelXMarker corner="tr" />
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#121314]">
              01 // Ecosystem
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FOOTER.ecosystem.map((link) => (
                <li key={link.href}>
                  <RollingLink
                    useNextLink={link.href.startsWith("/")}
                    href={link.href}
                    label={link.label}
                    hoverInk
                    className="inline-flex min-h-8 items-center font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-[#26292e] motion-reduce:hover:text-[#121314]"
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Legal */}
          <div className="relative border-r border-b border-dotted border-[#121314]/35 p-6 sm:p-8 md:col-span-3">
            <PixelXMarker corner="tr" />
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#121314]">
              02 // Legal &amp; Governance
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FOOTER.legal.map((link) => (
                <li key={link.href}>
                  <RollingLink
                    useNextLink={link.href.startsWith("/")}
                    href={link.href}
                    label={link.label}
                    hoverInk
                    className="inline-flex min-h-8 items-center font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-[#26292e] motion-reduce:hover:text-[#121314]"
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Telemetry & Region */}
          <div className="relative flex flex-col justify-between border-r border-b border-dotted border-[#121314]/35 p-6 sm:p-8 md:col-span-2">
            <PixelXMarker corner="tr" />
            <PixelXMarker corner="br" />
            <div>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#121314]">
                03 // Region
              </h3>
              <p className="mt-4 font-mono text-[0.8125rem] font-semibold uppercase tracking-[0.04em] text-[#121314]">
                JAKARTA, ID
              </p>
              <p className="mt-1 font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#26292e]">
                PSAK // UU PDP
              </p>
            </div>
            <p className="mt-6 flex items-center gap-1.5 font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#26292e]">
              Made with <Heart className="size-3.5 fill-[#121314] text-[#121314]" aria-hidden /> in ID
            </p>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dotted border-[#121314]/35 py-4 font-mono text-[11px] uppercase tracking-[0.06em] text-[#26292e]">
          <p>{FOOTER.copyright}</p>
          <p className="text-[#121314]">ALL SYSTEMS OPERATIONAL // v1.0</p>
        </div>

        {/* Edge-to-Edge Signature Oversized Wordmark */}
        <p
          aria-hidden
          className="mt-4 select-none text-center font-display text-[clamp(3.25rem,14.5vw,12.5rem)] leading-[0.82] font-bold uppercase tracking-[-0.05em] text-[#121314]"
        >
          JAPRAERP
        </p>
      </div>
    </footer>
  );
}

