"use client";

import type { RefObject } from "react";
import { HEADER_ACTIONS } from "../content/navigation";
import { ScrambleLink } from "../primitives/ScrambleLink";
import { SweepPillCta } from "../primitives/SweepPillCta";
import { MobileMenuButton } from "./MobileMenuButton";

type HeaderActionsProps = {
  rightRef: RefObject<HTMLDivElement | null>;
  open: boolean;
  menuBtnRef: RefObject<HTMLButtonElement | null>;
  barTopRef: RefObject<HTMLSpanElement | null>;
  barMidRef: RefObject<HTMLSpanElement | null>;
  barBotRef: RefObject<HTMLSpanElement | null>;
  onToggleMenu: () => void;
};

/** Right-hand header cluster: auth link, primary CTA, and mobile trigger. */
export function HeaderActions({
  rightRef,
  open,
  menuBtnRef,
  barTopRef,
  barMidRef,
  barBotRef,
  onToggleMenu,
}: HeaderActionsProps) {
  return (
    <div
      ref={rightRef}
      className="nav-morph-slot flex shrink-0 items-center lg:pointer-events-auto"
    >
      <div data-intro="nav-right" className="flex items-center gap-1.5">
        <span className="hidden xl:inline-flex">
          <ScrambleLink
            useNextLink
            href={HEADER_ACTIONS.login.href}
            label={HEADER_ACTIONS.login.label}
            cursorMode="morph"
            className="btn min-h-10 rounded-md font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-ink"
          />
        </span>
        <span className="hidden lg:inline-flex xl:hidden">
          <ScrambleLink
            useNextLink
            href={HEADER_ACTIONS.login.href}
            label={HEADER_ACTIONS.login.shortLabel}
            cursorMode="morph"
            className="btn min-h-10 rounded-md font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-ink"
          />
        </span>
        <span className="hidden sm:inline-flex">
          <SweepPillCta
            href={HEADER_ACTIONS.demo.href}
            label={HEADER_ACTIONS.demo.shortLabel}
            size="md"
          />
        </span>
        <span className="inline-flex lg:hidden">
          <MobileMenuButton
            open={open}
            menuBtnRef={menuBtnRef}
            barTopRef={barTopRef}
            barMidRef={barMidRef}
            barBotRef={barBotRef}
            onToggle={onToggleMenu}
          />
        </span>
      </div>
    </div>
  );
}

