"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "../primitives/primitives";
import { DesktopNav } from "./DesktopNav";
import { HeaderActions } from "./HeaderActions";
import { MobileMenuSheet } from "./MobileMenuSheet";
import { useHeaderScrollPill } from "./useHeaderScrollPill";
import { useMobileMenuMorph } from "./useMobileMenuMorph";

/** Global sticky header (PRD 11 §3.1): Loopsii-style floating glass pill driven by GPU GSAP ScrollTrigger. */
export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const {
    menuBtnRef,
    capsuleRef,
    sheetRef,
    backdropRef,
    barTopRef,
    barMidRef,
    barBotRef,
    toggleMenu,
    closeFromBackdrop,
    closeMenu,
  } = useMobileMenuMorph(open, setOpen);
  const { pillRef, leftRef, navRef, rightRef } = useHeaderScrollPill(capsuleRef);

  return (
    <header data-intro="header" className="nav-header fixed inset-x-0 top-0 z-50">
      <div
        ref={backdropRef}
        aria-hidden
        onClick={closeFromBackdrop}
        className={cn(
          "fixed inset-0 -z-10 bg-bg/45 opacity-0 lg:hidden",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
      />

      <div
        ref={capsuleRef}
        className="nav-capsule mx-auto max-lg:overflow-hidden"
      >
        <div data-intro="nav-pill" aria-hidden className="nav-pill-intro">
          <div ref={pillRef} className="nav-pill-bg nav-glass" />
        </div>

        <div aria-hidden className="nav-aperture-fx">
          <span data-intro="nav-aperture-glint" className="nav-aperture-glint" />
        </div>

        <div className="nav-inner flex h-16 items-center justify-between gap-3 lg:h-auto">
          <div
            ref={leftRef}
            className="nav-morph-slot shrink-0 lg:pointer-events-auto"
          >
            <div data-intro="nav-left">
              <Logo />
            </div>
          </div>

          <DesktopNav navRef={navRef} />

          <HeaderActions
            rightRef={rightRef}
            open={open}
            menuBtnRef={menuBtnRef}
            barTopRef={barTopRef}
            barMidRef={barMidRef}
            barBotRef={barBotRef}
            onToggleMenu={toggleMenu}
          />
        </div>

        <MobileMenuSheet open={open} sheetRef={sheetRef} onClose={closeMenu} />
      </div>
    </header>
  );
}
