import { Heart } from "lucide-react";
import { FOOTER } from "../content/navigation";
import { PixelXMarker } from "../primitives/BlueprintGrid";
import { LogoMark } from "../primitives/primitives";
import { ScrambleLink } from "../primitives/ScrambleLink";
import { FooterMonumentWordmark } from "./FooterMonumentWordmark";
import { FooterTelemetryBar } from "./FooterTelemetryBar";

type FooterLink = {
  href: string;
  label: string;
};

function PixelArrowDiagIcon() {
  return (
    <svg
      viewBox="0 0 11 11"
      width="10"
      height="10"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="shrink-0 opacity-0 -translate-x-0.5 translate-y-0.5 transition-all duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
    >
      <rect x="3" y="1" width="7" height="1.5" fill="currentColor" />
      <rect x="8.5" y="1" width="1.5" height="7" fill="currentColor" />
      <rect x="6.5" y="3" width="1.5" height="1.5" fill="currentColor" />
      <rect x="4.5" y="5" width="1.5" height="1.5" fill="currentColor" />
      <rect x="2.5" y="7" width="1.5" height="1.5" fill="currentColor" />
      <rect x="1" y="8.5" width="1.5" height="1.5" fill="currentColor" />
    </svg>
  );
}

function FooterLinkItem({ link }: { link: FooterLink }) {
  return (
    <li>
      <ScrambleLink
        useNextLink={link.href.startsWith("/")}
        href={link.href}
        label={link.label}
        hoverInk
        cursorMode="morph"
        className="-mx-2 inline-flex min-h-8 items-center gap-2 rounded-md px-2 font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-[#2c1e38] transition-colors motion-reduce:hover:text-[#121314]"
      >
        <PixelArrowDiagIcon />
      </ScrambleLink>
    </li>
  );
}

/** Global footer in north.cloud Nebula Lavender world (PRD 11 §3.10). */
export function LandingFooter() {
  return (
    <footer
      data-scroll-theme="nebula-light"
      data-nav-light-zone
      style={{
        ["--text" as string]: "#121314",
        ["--muted" as string]: "#2c1e38",
        ["--border" as string]: "rgba(18, 19, 20, 0.28)",
      }}
      className="cv-section relative overflow-hidden border-t border-solid border-[var(--nc-border)] bg-[#d591fe] text-[#121314]"
    >
      <div className="bp-container pt-10 pb-8 lg:pt-14 lg:pb-10">
        {/* Top Utility Seam: Operational status, Jakarta time, and Back-to-top */}
        <FooterTelemetryBar />

        {/* 12-Column Swiss Blueprint Sitemap Grid */}
        <div className="relative grid border-r border-b border-l border-solid border-[var(--nc-border)] md:grid-cols-12">
          <PixelXMarker corner="bl" mode="tee-right" />
          <PixelXMarker corner="br" mode="tee-left" />

          {/* Col 1: Brand Statement */}
          <div className="relative p-6 sm:p-8 md:col-span-6 xl:col-span-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="inline-flex rounded-sm bg-[#121314] p-1">
                  <LogoMark className="size-7" />
                </span>
                <div>
                  <p className="font-display text-[1rem] font-semibold uppercase tracking-[0.03em] text-[#121314]">
                    Japra Technologies
                  </p>
                  <p className="font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#2c1e38]">
                    PT Japra Solusi Teknologi
                  </p>
                </div>
              </div>

              <p className="mt-8 max-w-[26ch] font-display text-[clamp(1.25rem,2vw,1.625rem)] leading-[1.22] font-medium tracking-[-0.02em] text-[#121314]">
                {FOOTER.greeting}
              </p>
            </div>
          </div>

          {/* Col 2: Ecosystem Directory */}
          <div className="relative p-6 sm:p-8 md:col-span-6 xl:col-span-3 xl:p-7">
            <h3 className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[#121314]">
              Ecosystem
            </h3>

            <ul className="mt-5 space-y-1.5">
              {FOOTER.ecosystem.map((link) => (
                <FooterLinkItem key={link.href} link={link} />
              ))}
            </ul>
          </div>

          {/* Col 3: Legal & Governance */}
          <div className="relative p-6 sm:p-8 md:col-span-6 xl:col-span-3 xl:p-7">
            <h3 className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[#121314]">
              Governance
            </h3>

            <ul className="mt-5 space-y-1.5">
              {FOOTER.legal.map((link) => (
                <FooterLinkItem key={link.href} link={link} />
              ))}
            </ul>
          </div>

          {/* Col 4: Headquarters & Compliance */}
          <div className="relative flex flex-col justify-between p-6 sm:p-8 md:col-span-6 xl:col-span-2 xl:p-7">

            <div>
              <h3 className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[#121314]">
                Region
              </h3>
              <p className="mt-5 font-mono text-[0.8125rem] font-semibold uppercase tracking-[0.04em] text-[#121314]">
                Jakarta, ID
              </p>
              <p className="mt-1.5 font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#2c1e38]">
                PSAK · UU PDP
              </p>
            </div>

            <p className="mt-8 flex items-center gap-1.5 font-mono text-[0.75rem] uppercase tracking-[0.04em] text-[#2c1e38]">
              Made with{" "}
              <Heart
                className="size-3.5 fill-[#121314] text-[#121314]"
                aria-hidden
              />{" "}
              in ID
            </p>
          </div>
        </div>

        {/* Bottom Legal Colophon */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-r border-b border-l border-solid border-[var(--nc-border)] px-6 py-3.5 font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[#2c1e38] sm:px-8">
          <PixelXMarker corner="bl" mode="tee-right" />
          <PixelXMarker corner="br" mode="tee-left" />
          <p>{FOOTER.copyright}</p>
          <p className="text-[#121314]">v1.0</p>
        </div>

        {/* Interactive Monumental Wordmark */}
        <FooterMonumentWordmark />
      </div>
    </footer>
  );
}
