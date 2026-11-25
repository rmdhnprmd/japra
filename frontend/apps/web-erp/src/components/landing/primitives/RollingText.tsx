"use client";

import Link from "next/link";
import type { MouseEventHandler, ReactNode, RefObject } from "react";
import { cn } from "@/lib/utils";
import { useRollingHover, type RollingHoverBindings } from "./useRollingHover";

export { useRollingHover, type RollingHoverBindings };

/** Clipped dual-layer text slot animated by useRollingHover. Parent element should carry `group`. */
export function RollingSlot({
  label,
  topRef,
  bottomRef,
  hoverInk = false,
}: {
  label: string;
  topRef: RefObject<HTMLSpanElement | null>;
  bottomRef: RefObject<HTMLSpanElement | null>;
  hoverInk?: boolean;
}) {
  return (
    <span className="relative inline-block overflow-hidden leading-[1.2]">
      <span
        ref={topRef}
        className="block group-hover:will-change-transform group-focus-visible:will-change-transform"
      >
        {label}
      </span>
      <span
        ref={bottomRef}
        aria-hidden
        style={{ opacity: 0 }}
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 block group-hover:will-change-transform group-focus-visible:will-change-transform motion-reduce:hidden",
          hoverInk && "text-ink",
        )}
      >
        {label}
      </span>
    </span>
  );
}

type RollingLinkProps = {
  href: string;
  label: string;
  className?: string;
  hoverInk?: boolean;
  useNextLink?: boolean;
  tabIndex?: number;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  "data-menu-item"?: boolean;
  "data-cursor-mode"?: "morph" | "link" | "ignore" | "native";
  children?: ReactNode;
};

/**
 * Anchor / Next.js Link with GSAP slot-roll label animation.
 * Any `children` (such as a trailing icon) render beside the rolling label so their
 * own hover choreography remains independent.
 */
export function RollingLink({
  href,
  label,
  className,
  hoverInk = false,
  useNextLink = false,
  tabIndex,
  onClick,
  "data-menu-item": dataMenuItem,
  "data-cursor-mode": dataCursorMode,
  children,
}: RollingLinkProps) {
  const { topRef, bottomRef, handlers } = useRollingHover();

  const sharedProps = {
    href,
    tabIndex,
    onClick,
    ...(dataMenuItem !== undefined ? { "data-menu-item": dataMenuItem } : {}),
    ...(dataCursorMode !== undefined ? { "data-cursor-mode": dataCursorMode } : {}),
    ...handlers,
    className: cn("group", className),
  };

  const inner = (
    <>
      <RollingSlot
        label={label}
        topRef={topRef}
        bottomRef={bottomRef}
        hoverInk={hoverInk}
      />
      {children}
    </>
  );

  if (useNextLink) {
    return <Link {...sharedProps}>{inner}</Link>;
  }

  return <a {...sharedProps}>{inner}</a>;
}
