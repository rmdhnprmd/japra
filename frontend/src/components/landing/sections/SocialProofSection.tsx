import { SOCIAL_PROOF } from "../content/socialProofContent";
import { PixelXMarker } from "../primitives/BlueprintGrid";
import { SectionHeading } from "../primitives/primitives";
import { TestimonialsColumns } from "../primitives/TestimonialsColumns";

/**
 * Social proof section (PRD 11 §3.7.1) — infinite vertical GSAP testimonial
 * columns inspired by @efferd/testimonials-6 using static dummy data.
 */
export function SocialProofSection() {
  const hasLogos = SOCIAL_PROOF.logos.length > 0;
  const hasTestimonials = SOCIAL_PROOF.testimonials.length > 0;

  if (!hasLogos && !hasTestimonials) return null;

  return (
    <section
      aria-label="Social proof"
      data-scroll-theme="black"
      className="section-y cv-section bg-[var(--nc-bg)] text-[var(--nc-fg)]"
    >
      <div className="bp-container">
        {hasLogos ? (
          <div className="bp-border-t bp-border-l bp-border-r relative flex flex-wrap items-center justify-center gap-10 px-6 py-8">
            <PixelXMarker corner="tl" />
            <PixelXMarker corner="tr" />
            {SOCIAL_PROOF.logos.map((logo) => (
              <div
                key={logo.name}
                className="flex h-10 items-center opacity-65 grayscale transition-[opacity,filter] hover:opacity-100 hover:grayscale-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo.src} alt={logo.name} className="h-full w-auto object-contain" loading="lazy" />
              </div>
            ))}
          </div>
        ) : null}

        {hasTestimonials ? (
          <>
            <div className="bp-border-t bp-border-b bp-border-l bp-border-r relative px-5 py-8 sm:px-8 sm:py-10">
              <PixelXMarker corner="tl" />
              <PixelXMarker corner="tr" />
              <PixelXMarker corner="bl" />
              <PixelXMarker corner="br" />
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
                <span>04 // PRODUCTION PROOF</span>
                <span className="text-accent">VERIFIED DEPLOYMENTS</span>
              </div>
              <SectionHeading
                id="testimonials-title"
                title={SOCIAL_PROOF.title}
                intro={SOCIAL_PROOF.intro}
                align="center"
              />
            </div>

            <TestimonialsColumns testimonials={SOCIAL_PROOF.testimonials} />
          </>
        ) : null}
      </div>
    </section>
  );
}

