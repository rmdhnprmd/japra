"use client";

import type { RefObject } from "react";

const BAR_TOP_STYLE = { transform: "translate3d(0, -5px, 0)" } as const;
const BAR_BOT_STYLE = { transform: "translate3d(0, 5px, 0)" } as const;

type MobileMenuButtonProps = {
  open: boolean;
  menuBtnRef: RefObject<HTMLButtonElement | null>;
  barTopRef: RefObject<HTMLSpanElement | null>;
  barMidRef: RefObject<HTMLSpanElement | null>;
  barBotRef: RefObject<HTMLSpanElement | null>;
  onToggle: () => void;
};

/** Hamburger-to-X toggle button for the mobile navigation sheet. */
export function MobileMenuButton({
  open,
  menuBtnRef,
  barTopRef,
  barMidRef,
  barBotRef,
  onToggle,
}: MobileMenuButtonProps) {
  return (
    <button
      ref={menuBtnRef}
      type="button"
      className="icon-btn size-10 rounded-md border border-dotted border-line"
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls="mobile-menu"
      onClick={onToggle}
    >
      <span aria-hidden className="relative grid size-5 place-items-center">
        <span
          ref={barTopRef}
          style={BAR_TOP_STYLE}
          className="col-start-1 row-start-1 block h-[1.75px] w-[18px] rounded-full bg-current"
        />
        <span
          ref={barMidRef}
          className="col-start-1 row-start-1 block h-[1.75px] w-[18px] rounded-full bg-current"
        />
        <span
          ref={barBotRef}
          style={BAR_BOT_STYLE}
          className="col-start-1 row-start-1 block h-[1.75px] w-[18px] rounded-full bg-current"
        />
      </span>
    </button>
  );
}

