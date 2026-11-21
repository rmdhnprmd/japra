"use client";

import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useScrambleHover } from "./useScrambleHover";

type ScrambleLinkProps = {
  href: string;
  label: string;
  className?: string;
  hoverInk?: boolean;
  useNextLink?: boolean;
  cursorMode?: "morph" | "link";
  tabIndex?: number;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  children?: ReactNode;
};

/**
 * Anchor / Next.js Link with directional left-to-right 1px underline wipe
 * and brief `0123456789:;/` timecode glyph scramble on mouse pointer enter.
 * Uses an invisible width-locking reference span so scrambling never causes layout shift.
 */
export function ScrambleLink({
  href,
  label,
  className,
  hoverInk = false,
  useNextLink = false,
  cursorMode = "link",
  tabIndex,
  onClick,
  children,
}: ScrambleLinkProps) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  const sharedProps = {
    href,
    tabIndex,
    onClick,
    onPointerEnter: handlePointerEnter,
    "data-cursor-mode": cursorMode,
    className: cn("scramble-link group", className),
  };

  const inner = (
    <>
      <span
        className={cn(
          "scramble-link__label relative inline-block whitespace-nowrap",
          hoverInk && "group-hover:text-ink group-focus-visible:text-ink",
        )}
      >
        <span className="opacity-0 select-none" aria-hidden="true">
          {label}
        </span>
        <span className="sr-only">{label}</span>
        <span
          ref={displayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {label}
        </span>
      </span>
      {children}
    </>
  );

  if (useNextLink) {
    return <Link {...sharedProps}>{inner}</Link>;
  }

  return <a {...sharedProps}>{inner}</a>;
}

