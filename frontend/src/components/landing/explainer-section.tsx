import * as React from "react";
import { Workflow } from "lucide-react";
import { Reveal } from "./reveal";
import { MotionExplainer } from "./motion-explainer";

export function ExplainerSection() {
  return (
    <section
      id="explainer"
      className="relative z-10 py-16 md:py-28 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        <Reveal className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-emerald-400">
            <Workflow className="w-4 h-4" />
            <span>Real-Time Motion Explainer</span>
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-tight">
            Watch How a Single Checkout Ripples Across Your Entire Enterprise in 30 Milliseconds.
          </h2>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
            Legacy ERPs batch-sync overnight, leaving executives blind and inventory counts wrong.
            Explore our interactive 4-stage pipeline below—or let the explainer play automatically.
          </p>
        </Reveal>

        <Reveal delay={120}>
          <MotionExplainer />
        </Reveal>
      </div>
    </section>
  );
}

