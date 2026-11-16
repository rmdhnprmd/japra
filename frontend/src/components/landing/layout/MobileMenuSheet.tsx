"use client";

import { memo, type RefObject } from "react";
import { ArrowRight } from "lucide-react";
import { HEADER_ACTIONS, NAV_ITEMS } from "../content/navigation";
import { RollingLink } from "../primitives/RollingText";

export const MobileMenuSheet = memo(function MobileMenuSheet({
  open,
  sheetRef,
  onClose,
}: {
  open: boolean;
  sheetRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
}) {
  return (
    <div
      id="mobile-menu"
      ref={sheetRef}
      data-lenis-prevent
      hidden
      inert={!open}
      className="relative z-10 max-h-[calc(100dvh-6rem)] overflow-y-auto px-3 pb-3 lg:hidden"
    >
      <div data-menu-divider className="mb-2 border-t border-dotted border-line" />
      <nav aria-label="Mobile">
        <ul>
          {NAV_ITEMS.map((item) => (
            <li key={item.href} data-menu-item>
              <RollingLink
                useNextLink={item.href.startsWith("/")}
                href={item.href}
                label={item.label}
                hoverInk
                onClick={onClose}
                className="font-display flex min-h-14 items-center justify-between border-b border-dotted border-line/60 px-4 text-[1.25rem] font-medium uppercase tracking-[0.02em] transition-colors hover:bg-accent-soft"
              >
                <ArrowRight className="size-4 text-muted transition-colors group-hover:text-ink" aria-hidden />
              </RollingLink>
            </li>
          ))}
        </ul>
      </nav>
      <div data-menu-divider className="my-3 border-t border-dotted border-line" />
      <div className="grid gap-2 px-2 pb-1">
        <RollingLink
          href={HEADER_ACTIONS.demo.href}
          label={HEADER_ACTIONS.demo.label}
          onClick={onClose}
          data-menu-item
          className="btn btn-primary btn-lg rounded-md font-mono uppercase tracking-[0.04em]"
        >
          <ArrowRight className="btn-arrow size-4" aria-hidden />
        </RollingLink>
        <RollingLink
          useNextLink
          href={HEADER_ACTIONS.login.href}
          label={HEADER_ACTIONS.login.label}
          onClick={onClose}
          data-menu-item
          className="btn btn-glass btn-lg rounded-md border border-dotted border-line font-mono uppercase tracking-[0.04em]"
        />
      </div>
    </div>
  );
});

