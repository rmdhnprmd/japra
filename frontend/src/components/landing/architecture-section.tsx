import * as React from "react";
import { Cpu } from "lucide-react";
import { Reveal } from "./reveal";
import { ArchitectureVisualizer } from "./architecture-visualizer";

export function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="relative z-10 py-16 md:py-28 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        <Reveal className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-rose-400">
            <Cpu className="w-4 h-4" />
            <span>Cloud-Native System Architecture</span>
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white leading-tight">
            Built Like a Financial Exchange. Accessible Like a Modern Web App.
          </h2>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
            Underneath Japra&apos;s clean interface sits a four-tier distributed architecture designed for
            strict ACID serialization, instant failover, and cryptographic tenant separation.
          </p>
        </Reveal>

        <Reveal delay={120}>
          <ArchitectureVisualizer />
        </Reveal>
      </div>
    </section>
  );
}

