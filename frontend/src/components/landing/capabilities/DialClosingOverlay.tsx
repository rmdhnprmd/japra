"use client";

import type { RefObject } from "react";
import { ArrowDown } from "lucide-react";
import { RollingLink } from "../primitives/RollingText";
import { DEFAULT_CLOSING_TRAVEL } from "./cylinderMath";

export type CapabilitiesDialClosing = {
  body: string;
  cta: { label: string; href: string };
};

export function DialClosingOverlay({
  closing,
  closingRef,
  isVisible,
  hasMultipleItems,
}: {
  closing: CapabilitiesDialClosing;
  closingRef: RefObject<HTMLDivElement | null>;
  isVisible: boolean;
  hasMultipleItems: boolean;
}) {
  return (
    <div
      ref={closingRef}
      aria-hidden={!isVisible}
      className="absolute inset-x-0 top-[calc(50%+2.75rem)] bottom-0 z-30 flex flex-col items-center justify-center px-2 text-center sm:top-[calc(50%+3.5rem)] lg:top-[calc(50%+4rem)]"
      style={{
        visibility: hasMultipleItems ? "hidden" : "visible",
        transform: hasMultipleItems
          ? `translate3d(0, ${DEFAULT_CLOSING_TRAVEL}px, 0)`
          : "translate3d(0, 0, 0)",
        pointerEvents: hasMultipleItems ? "none" : "auto",
      }}
    >
      <p className="max-w-[36rem] font-mono text-[0.875rem] leading-relaxed text-muted sm:text-[0.9375rem]">
        {closing.body}
      </p>
      <RollingLink
        href={closing.cta.href}
        label={closing.cta.label}
        tabIndex={isVisible ? 0 : -1}
        className="btn btn-glass mt-4 rounded-md border border-dotted border-line font-mono text-[0.8125rem] uppercase tracking-[0.04em] sm:mt-5"
      >
        <ArrowDown
          className="size-4 transition-transform duration-200 group-hover:translate-y-0.5"
          aria-hidden
        />
      </RollingLink>
    </div>
  );
}

