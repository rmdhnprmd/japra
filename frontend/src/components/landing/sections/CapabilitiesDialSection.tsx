import { CapabilitiesDial } from "../capabilities/CapabilitiesDial";
import { CAPABILITIES_DIAL } from "../content/capabilitiesContent";
import { SectionHeading } from "../primitives/primitives";

/**
 * Platform capabilities 3D cylindrical dial (replaces the flat marquee strip).
 * Server-rendered heading + shell; GSAP ScrollTrigger hydrates on idle inside the client island.
 */
export function CapabilitiesDialSection() {
  const header = (
    <SectionHeading
      id="capabilities-title"
      title={CAPABILITIES_DIAL.title}
      intro={CAPABILITIES_DIAL.intro}
      align="center"
    />
  );

  return (
    <section
      id="capabilities"
      aria-labelledby="capabilities-title"
      data-scroll-theme="black"
      className="bg-[var(--nc-bg)] py-[calc(var(--section-y)*0.4)] text-[var(--nc-fg)]"
    >
      <CapabilitiesDial
        items={CAPABILITIES_DIAL.items}
        header={header}
        closing={CAPABILITIES_DIAL.closing}
      />
    </section>
  );
}

