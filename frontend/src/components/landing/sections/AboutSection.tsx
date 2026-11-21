import { ABOUT } from "../content/aboutContent";
import { BlueprintCell } from "../primitives/BlueprintGrid";
import { JapraDotMatrixEmblem, PixelArrowTrIcon } from "./about/JapraDotMatrixEmblem";

const MILESTONE_FIGURES = ["FOUNDATION", "72h OFFLINE", "<10ms POS"] as const;

/** Company profile & track record for the dedicated /about route in north.cloud Obsidian Black blueprint grid. */
export function AboutSection() {
  return (
    <section
      id="about"
      data-scroll-theme="black"
      aria-labelledby="about-title"
      className="pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-36 lg:pb-24"
    >
      <div className="bp-container">
        <BlueprintCell
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"
        >
          <p className="font-mono text-xs tracking-[0.14em] text-[#d591fe] uppercase">
            00 // {ABOUT.legalName} · {ABOUT.brand}
          </p>
          <h1
            id="about-title"
            className="font-display mt-4 max-w-[18ch] text-[clamp(2.5rem,6vw,5.25rem)] leading-[0.94] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
          >
            {ABOUT.title}
          </h1>
        </BlueprintCell>

        <div className="grid lg:grid-cols-12">
          {/* Left 50% Tall Cell: Vision & Numbered Missions */}
          <BlueprintCell
            borders={{ right: true, bottom: true, dashedLeft: true }}
            nodes={["bl", "br"]}
            className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6 lg:p-12"
          >
            <div>
              <p className="font-mono text-xs tracking-[0.14em] text-[var(--nc-muted)] uppercase">
                Vision &amp; Mission
              </p>
              <blockquote
                data-reveal
                className="font-display mt-6 max-w-[20ch] text-[clamp(1.75rem,3.4vw,2.9rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-[var(--nc-strong)] uppercase"
              >
                {ABOUT.vision}
              </blockquote>
            </div>

            <ol className="mt-12 space-y-5 border-t border-dotted border-[var(--nc-border)] pt-8">
              {ABOUT.missions.map((mission, idx) => (
                <li key={mission} className="grid grid-cols-[2.5rem_1fr] items-start gap-3">
                  <span className="font-mono text-xs font-medium tracking-[0.08em] text-[#d591fe]">
                    [0{idx + 1}]
                  </span>
                  <p className="font-mono text-[0.8125rem] leading-[1.7] text-[var(--nc-fg)]">
                    {mission}
                  </p>
                </li>
              ))}
            </ol>
          </BlueprintCell>

          {/* Right 50% Column: Track Record Top + Split Glyph/Trial CTA Bottom */}
          <div className="flex flex-col lg:col-span-6">
            {/* Top Benchmark & Milestones Cell */}
            <BlueprintCell
              borders={{ right: true, bottom: true }}
              nodes={["tr", "br"]}
              className="grid gap-6 border-l bp-border-l p-6 sm:grid-cols-[0.8fr_1.2fr] sm:p-8 lg:border-l-0 lg:p-10"
            >
              <div>
                <h3 className="font-mono text-xs tracking-[0.08em] text-[var(--nc-strong)] uppercase">
                  Track record &amp; milestones
                </h3>
                <p className="font-mono mt-2 text-xs leading-relaxed text-[var(--nc-muted)]">
                  Production-tested architecture built for multi-branch velocity.
                </p>
              </div>

              <ol className="space-y-5">
                {ABOUT.milestones.map((m, idx) => (
                  <li key={m.code} className="border-b border-dotted border-[var(--nc-border)] pb-4 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-display text-[1.625rem] leading-none font-semibold tracking-[-0.02em] text-[var(--nc-strong)]">
                        {MILESTONE_FIGURES[idx]}
                      </span>
                      <span className="font-mono text-[11px] tracking-[0.08em] text-[#d591fe] uppercase">
                        {m.code}
                      </span>
                    </div>
                    <p className="font-mono mt-2 text-xs leading-relaxed text-[var(--nc-muted)]">
                      {m.body}
                    </p>
                  </li>
                ))}
              </ol>
            </BlueprintCell>

            {/* Bottom Split: Left Dot-Matrix JAPRA Emblem | Right Lead + Lavender Trial CTA */}
            <div className="grid flex-1 sm:grid-cols-2">
              <BlueprintCell
                borders={{ right: true, bottom: true }}
                nodes={["br"]}
                className="group flex min-h-[13rem] items-center justify-center border-l bp-border-l p-6 sm:min-h-[15rem] lg:border-l-0"
              >
                <JapraDotMatrixEmblem />
              </BlueprintCell>

              <div className="grid grid-rows-[1fr_auto]">
                <BlueprintCell
                  borders={{ right: true, bottom: true }}
                  nodes={["br"]}
                  className="border-l bp-border-l p-6 sm:border-l-0"
                >
                  <p className="font-mono text-xs leading-[1.7] text-[var(--nc-muted)]">
                    <strong className="font-medium text-[var(--nc-strong)]">
                      {ABOUT.legalName}
                    </strong>{" "}
                    {ABOUT.introLead}
                  </p>
                </BlueprintCell>

                <a
                  href="#cta"
                  data-cursor-mode="link"
                  className="bp-lavender-tile group relative flex min-h-[8.5rem] flex-col justify-between p-6"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs tracking-[0.06em] uppercase">
                      Start Your
                    </span>
                    <PixelArrowTrIcon />
                  </div>
                  <span className="font-display text-[1.75rem] leading-none font-semibold tracking-[-0.025em]">
                    14-Day Trial
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
