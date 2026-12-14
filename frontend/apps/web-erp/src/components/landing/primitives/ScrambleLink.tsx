"use client";

import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  MouseEventHandler,
  PointerEvent,
  ReactNode,
  RefObject,
} from "react";
import { cn } from "@/lib/utils";
import { useScrambleHover } from "./useScrambleHover";

export { useScrambleHover };

/**
 * Width-locked timecode glyph scramble slot with directional 1px underline wipe.
 * Parent element should carry `scramble-link group`.
 */
export function ScrambleSlot({
  label,
  displayRef,
  hoverInk = false,
}: {
  label: string;
  displayRef: RefObject<HTMLSpanElement | null>;
  hoverInk?: boolean;
}) {
  return (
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
  );
}

type ScrambleLinkProps = {
  href: string;
  label: string;
  className?: string;
  hoverInk?: boolean;
  useNextLink?: boolean;
  cursorMode?: "morph" | "link";
  dataCursorLavender?: "true";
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
  dataCursorLavender,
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
    ...(dataCursorLavender !== undefined
      ? { "data-cursor-lavender": dataCursorLavender }
      : {}),
    className: cn("scramble-link group", className),
  };

  const inner = (
    <>
      <ScrambleSlot
        label={label}
        displayRef={displayRef}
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

type ScrambleButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  label: string;
  hoverInk?: boolean;
  cursorMode?: "morph" | "link";
  dataCursorLavender?: "true";
  children?: ReactNode;
};

/**
 * Button counterpart to ScrambleLink for interactive tabs, topic pills, and actions
 * using the same width-locked timecode glyph scramble and directional 1px underline wipe.
 */
export function ScrambleButton({
  label,
  className,
  hoverInk = false,
  cursorMode = "link",
  dataCursorLavender,
  type = "button",
  onPointerEnter,
  children,
  ...buttonProps
}: ScrambleButtonProps) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  const handleCombinedPointerEnter = (e: PointerEvent<HTMLButtonElement>) => {
    handlePointerEnter(e);
    onPointerEnter?.(e);
  };

  return (
    <button
      {...buttonProps}
      type={type}
      onPointerEnter={handleCombinedPointerEnter}
      data-cursor-mode={cursorMode}
      data-cursor-lavender={dataCursorLavender}
      className={cn("scramble-link group", className)}
    >
      <ScrambleSlot
        label={label}
        displayRef={displayRef}
        hoverInk={hoverInk}
      />
      {children}
    </button>
  );
}

