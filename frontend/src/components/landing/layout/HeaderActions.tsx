"use client";

import type { RefObject } from "react";
import { HEADER_ACTIONS } from "../content/navigation";
import { RollingLink } from "../primitives/RollingText";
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
      className="flex shrink-0 items-center gap-1.5 lg:pointer-events-auto lg:will-change-transform"
    >
      <span data-intro="nav-item" className="hidden xl:inline-flex">
        <RollingLink
          useNextLink
          href={HEADER_ACTIONS.login.href}
          label={HEADER_ACTIONS.login.label}
          className="btn min-h-10 rounded-md font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-ink"
        />
      </span>
      <span data-intro="nav-item" className="hidden lg:inline-flex xl:hidden">
        <RollingLink
          useNextLink
          href={HEADER_ACTIONS.login.href}
          label={HEADER_ACTIONS.login.shortLabel}
          className="btn min-h-10 rounded-md font-mono text-[0.8125rem] uppercase tracking-[0.04em] text-ink"
        />
      </span>
      <span data-intro="nav-item" className="hidden sm:inline-flex">
        <SweepPillCta
          href={HEADER_ACTIONS.demo.href}
          label={HEADER_ACTIONS.demo.shortLabel}
          size="md"
        />
      </span>
      <span data-intro="nav-item" className="inline-flex lg:hidden">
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
  );
}

