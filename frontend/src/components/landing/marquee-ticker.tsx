import * as React from "react";
import { MARQUEE_ITEMS } from "./constants";

export function MarqueeTicker() {
  return (
    <div className="relative z-10 border-b border-white/10 bg-black/50 py-3 sm:py-3.5 overflow-hidden lp-marquee-wrap">
      <div className="flex w-max lp-marquee">
        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
          <div
            key={idx}
            className="flex items-center gap-2.5 sm:gap-3 px-4 sm:px-6 text-[11px] sm:text-xs font-mono tracking-wider text-zinc-300"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

