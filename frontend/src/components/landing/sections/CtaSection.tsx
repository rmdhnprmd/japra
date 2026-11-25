import { cn } from "@/lib/utils";
import { CTA } from "../content/ctaContent";
import { DemoRequestForm } from "../forms/DemoRequestForm";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";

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
        <div className="grid lg:grid-cols-12 lg:grid-rows-[auto_auto_auto]">
          <div className="flex flex-col lg:col-span-5 lg:row-span-3 lg:grid lg:grid-rows-subgrid">
            <BlueprintCell
              borders={{ top: true, right: true, bottom: true, left: true }}
              nodes={[
                "tl",
                { corner: "bl", mode: "tee-right" },
                { corner: "br", mode: "tee-left" },
              ]}
              className="flex-1 p-6 sm:p-8 lg:row-start-1 lg:border-r-0 lg:p-10"
            >
              <PixelXMarker corner="tr" className="lg:hidden" />

              <h2
                id="cta-title"
                className="h2 uppercase tracking-[-0.03em] text-[var(--nc-strong)]"
                data-reveal
              >
                {CTA.title}
              </h2>
              <p
                className="mt-5 font-mono text-[0.875rem] leading-[1.68] text-[var(--nc-fg)] sm:text-[0.9375rem]"
                data-reveal
              >
                {CTA.body}
              </p>
            </BlueprintCell>

            <dl className="grid grid-cols-2 lg:row-start-2 lg:row-span-2 lg:grid-rows-subgrid">
              {PROVISIONING_SPECS.map((spec, idx) => {
                const isLeftCol = idx % 2 === 0;
                const isBottomRow = idx >= 2;

                return (
                  <div
                    key={spec.label}
                    className={cn(
                      "relative px-5 py-4 sm:px-7 sm:py-5",
                      isBottomRow ? "lg:row-start-2" : "lg:row-start-1",
                      isLeftCol
                        ? "bp-border-l bp-border-r"
                        : "bp-border-r lg:border-r-0",
                      isBottomRow
                        ? "bp-border-b max-lg:border-b-0"
                        : "bp-border-b",
                    )}
                  >
                    {idx === 0 ? (
                      <>
                        <PixelXMarker corner="tr" mode="tee-down" />
                        <PixelXMarker corner="bl" mode="tee-right" />
                        <PixelXMarker corner="br" mode="cross" />
                      </>
                    ) : null}
                    {idx === 1 ? (
                      <>
                        <PixelXMarker corner="br" mode="tee-left" className="lg:hidden" />
                        <PixelXMarker corner="br" mode="cross" className="hidden lg:grid" />
                      </>
                    ) : null}
                    {idx === 2 ? (
                      <>
                        <PixelXMarker corner="bl" mode="corner-bl" className="hidden lg:grid" />
                        <PixelXMarker corner="br" mode="tee-up" />
                      </>
                    ) : null}
                    <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--nc-muted)]">
                      {spec.label}
                    </dt>
                    <dd className="mt-1.5 font-display text-sm font-medium uppercase tracking-[-0.01em] text-[var(--nc-strong)]">
                      {spec.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>

          <div className="bp-border-t bp-border-b bp-border-l bp-border-r relative flex flex-col bg-[#16181b]/65 lg:col-span-7 lg:row-span-3 lg:grid lg:grid-rows-subgrid">
            <PixelXMarker corner="tl" mode="tee-right" className="lg:hidden" />
            <PixelXMarker corner="tl" mode="tee-down" className="hidden lg:grid" />
            <PixelXMarker corner="tr" mode="tee-left" className="lg:hidden" />
            <PixelXMarker corner="tr" mode="corner-tr" className="hidden lg:grid" />
            <PixelXMarker corner="bl" mode="corner-bl" className="lg:hidden" />
            <PixelXMarker corner="bl" mode="tee-up" className="hidden lg:grid" />
            <PixelXMarker corner="br" />
            <DemoRequestForm />
          </div>
        </div>
      </div>
    </section>
  );
}

