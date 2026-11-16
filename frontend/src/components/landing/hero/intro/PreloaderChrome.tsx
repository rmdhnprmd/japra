"use client";

import type { RefObject } from "react";
import { LogoMark } from "../../primitives/primitives";

export function PreloaderTopBar() {
  return (
    <div
      data-preloader-item
      className="flex flex-wrap items-center justify-between gap-3 border-b border-dotted border-[var(--nc-border)] pb-4"
    >
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-7 rounded-[4px]" />
        <span className="font-display text-[1.0625rem] font-semibold tracking-[0.04em] uppercase">
          JapraERP
        </span>
        <span className="font-mono border border-dotted border-[var(--nc-border)] px-1.5 py-0.5 text-[10.5px] tracking-[0.08em] text-[#afb8c2] uppercase">
          [v1.0]
        </span>
      </div>

      <div className="font-mono flex items-center gap-2 text-[11px] tracking-[0.12em] text-[#afb8c2] uppercase">
        <span className="relative flex size-2">
          <span className="animate-ping absolute inline-flex size-full rounded-full bg-positive opacity-65" />
          <span className="relative inline-flex size-2 rounded-full bg-positive" />
        </span>
        <span>UNIFIED LEDGER BOOT SEQUENCE</span>
      </div>
    </div>
  );
}

export function PreloaderBottomBar({
  counterRef,
}: {
  counterRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <div
      data-preloader-item
      className="flex flex-wrap items-end justify-between gap-4 border-t border-dotted border-[var(--nc-border)] pt-4 sm:pt-5"
    >
      <p className="font-mono text-[11px] tracking-[0.12em] text-[#afb8c2] uppercase">
        PSAK 202 · 24 SOD RULES · SUB-10MS
      </p>

      <div className="flex items-baseline gap-1.5">
        <span
          ref={counterRef}
          className="font-display tabular text-[clamp(2.75rem,8vw,6.75rem)] leading-none font-semibold tracking-[-0.04em] text-[#f8fcfd]"
        >
          000
        </span>
        <span className="font-mono text-base font-medium text-[#d591fe] sm:text-lg">
          %
        </span>
      </div>
    </div>
  );
}

