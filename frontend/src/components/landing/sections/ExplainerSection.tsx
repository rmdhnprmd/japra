import { EXPLAINER } from "../content/explainerContent";
import { BlueprintCell } from "../primitives/BlueprintGrid";
import { ExplainerComparison } from "./explainer/ExplainerComparison";

/** Problem vs Solution in north.cloud Obsidian Black split comparison grid. */
export function ExplainerSection() {
  return (
    <section
      id="explainer"
      data-scroll-theme="black"
      aria-labelledby="explainer-title"
      className="north-explainer-reveal relative z-10 pt-12 pb-12 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20"
    >
      <div className="bp-container">
        <div className="grid lg:grid-cols-2">
          {/* Left 50% Cell */}
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={["tl", "tr", "bl", "br"]}
            className="flex flex-col justify-between p-6 sm:p-8 lg:p-12"
          >
            <div>
              <p className="font-mono text-xs tracking-[0.14em] text-[var(--nc-muted)] uppercase">
                03 // OPERATIONAL CONTRAST
              </p>
              <h2
                id="explainer-title"
                data-reveal
                className="font-display mt-5 max-w-[16ch] text-[clamp(2.2rem,5vw,4.5rem)] leading-[0.95] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
              >
                {EXPLAINER.title}
              </h2>
              <p className="font-mono mt-6 max-w-[44ch] text-[0.875rem] leading-[1.7] text-[var(--nc-muted)]">
                {EXPLAINER.intro}
              </p>
            </div>

            <div className="mt-12 border-t border-dotted border-[var(--nc-border)] pt-6">
              <p className="font-mono text-sm font-medium tracking-[0.04em] text-[#d591fe]">
                Now it runs on JapraERP.
              </p>
              <p className="font-mono mt-1.5 text-xs text-[var(--nc-muted)]">
                Zero overnight batch imports. One real-time ledger across every outlet.
              </p>
            </div>
          </BlueprintCell>

          {/* Right 50% Cell */}
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true }}
            nodes={["tr", "br"]}
            className="lg:border-l-0 border-l bp-border-l p-6 sm:p-8 lg:p-10"
          >
            <ExplainerComparison />
          </BlueprintCell>
        </div>
      </div>
    </section>
  );
}
