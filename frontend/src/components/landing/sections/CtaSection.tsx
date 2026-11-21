import { CTA } from "../content/ctaContent";
import { DemoRequestForm } from "../forms/DemoRequestForm";
import { PixelXMarker } from "../primitives/BlueprintGrid";

const PROVISIONING_SPECS = [
  { label: "PROVISIONING", value: "24h Sandbox" },
  { label: "COMPLIANCE", value: "PSAK + UU PDP" },
  { label: "TENANCY", value: "Schema-Isolated" },
  { label: "ENGINEERING", value: "Direct Access" },
] as const;

/**
 * Lead capture / demo booking (PRD 11 §3.9).
 * The form is a client island; everything else is server-rendered.
 */
export function CtaSection() {
  return (
    <section
      id="cta"
      aria-labelledby="cta-title"
      data-scroll-theme="black"
      className="cv-section bg-[var(--nc-bg)] pt-[calc(var(--section-y)*0.45)] pb-[calc(var(--section-y)*0.85)] text-[var(--nc-fg)]"
    >
      <div className="bp-container">
        <div className="bp-border-t bp-border-l bp-border-r relative flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-8">
          <PixelXMarker corner="tl" />
          <PixelXMarker corner="tr" />
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
            04 // ENTERPRISE PROVISIONING
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-accent">
            DEDICATED SANDBOX &amp; DEMO
          </span>
        </div>

        <div className="grid lg:grid-cols-12">
          <div className="bp-border-t bp-border-b bp-border-l bp-border-r relative flex flex-col justify-between p-6 max-lg:border-b-0 sm:p-8 lg:col-span-5 lg:border-r-0 lg:p-10">
            <PixelXMarker corner="tl" />
            <PixelXMarker corner="bl" className="hidden lg:block" />

            <div>
              <h2
                id="cta-title"
                className="h2 uppercase tracking-[-0.03em] text-[var(--nc-strong)]"
                data-reveal
              >
                {CTA.title}
              </h2>
              <p
                className="mt-5 font-mono text-[0.875rem] leading-[1.68] text-muted sm:text-[0.9375rem]"
                data-reveal
              >
                {CTA.body}
              </p>
            </div>

            <dl className="mt-8 grid grid-cols-2 border-t border-l border-dotted border-line">
              {PROVISIONING_SPECS.map((spec) => (
                <div
                  key={spec.label}
                  className="border-r border-b border-dotted border-line px-3.5 py-3"
                >
                  <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    {spec.label}
                  </dt>
                  <dd className="mt-1 font-display text-sm font-medium uppercase tracking-[-0.01em] text-ink">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="bp-border-t bp-border-b bp-border-l bp-border-r relative bg-[#16181b]/65 p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <PixelXMarker corner="tl" />
            <PixelXMarker corner="tr" />
            <PixelXMarker corner="bl" />
            <PixelXMarker corner="br" />
            <DemoRequestForm />
          </div>
        </div>
      </div>
    </section>
  );
}

