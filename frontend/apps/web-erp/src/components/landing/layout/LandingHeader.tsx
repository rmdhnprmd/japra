"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "../primitives/primitives";
import { DesktopNav } from "./DesktopNav";
import { HeaderActions } from "./HeaderActions";
import { MobileMenuSheet } from "./MobileMenuSheet";
import { useHeaderScrollPill } from "./useHeaderScrollPill";
import { useMobileMenuMorph } from "./useMobileMenuMorph";

/** Global sticky full-width header: editorial top bar with Blueprint Seam Draw intro and 50%-hero headroom. */
export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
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

  useHeaderScrollPill(headerRef, open);

  return (
    <>
      <div
        ref={backdropRef}
        aria-hidden
        onClick={closeFromBackdrop}
        className={cn(
          "fixed inset-0 z-40 bg-bg/45 opacity-0 lg:hidden",
          open ? "pointer-events-auto" : "pointer-events-none",
        )}
      />

      <header
        ref={headerRef}
        data-intro="header"
        className="nav-header fixed inset-x-0 top-0 z-50"
      >
        <div
          ref={capsuleRef}
          data-menu-open={open ? "true" : undefined}
          className="nav-capsule max-lg:overflow-hidden"
        >
          <div aria-hidden className="nav-bar-backdrop" />
          <div data-intro="nav-seam" aria-hidden className="nav-seam-line" />

          <div aria-hidden className="nav-aperture-fx">
            <span data-intro="nav-aperture-glint" className="nav-aperture-glint" />
          </div>

          <div className="nav-inner bp-container flex h-16 items-center justify-between gap-3 lg:grid lg:h-[3.75rem] lg:grid-cols-[1fr_auto_1fr] lg:items-center">
            <div className="nav-morph-slot shrink-0 lg:pointer-events-auto lg:justify-self-start">
              <div data-intro="nav-left">
                <Logo />
              </div>
            </div>

            <DesktopNav />

            <HeaderActions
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
    </>
  );
}
