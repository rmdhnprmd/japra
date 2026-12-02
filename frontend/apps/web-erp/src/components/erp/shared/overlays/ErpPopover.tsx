"use client";

import type { CSSProperties, ReactNode, RefObject } from "react";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { useDismissibleLayer } from "@/components/shared/useDismissibleLayer";
import { cn } from "@/lib/utils";

type DismissRef = RefObject<HTMLElement | null>;

interface ErpPopoverProps {
  open: boolean;
  onClose: () => void;
  onEscape?: () => void;
  /** Additional refs treated as inside clicks alongside the popover surface itself. */
  dismissRefs?: DismissRef | ReadonlyArray<DismissRef>;
  portal?: boolean;
  role?: "dialog" | "menu";
  ariaLabel: string;
  style?: CSSProperties;
  className?: string;
  children: ReactNode;
}

/**
 * Shared dismissible floating surface for ERP popovers and action menus.
 */
export function ErpPopover({
  open,
  onClose,
  onEscape,
  dismissRefs,
  portal = false,
  role = "dialog",
  ariaLabel,
  style,
  className,
  children,
}: ErpPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const extraRefs = dismissRefs
    ? Array.isArray(dismissRefs)
      ? dismissRefs
      : [dismissRefs]
    : [];

  useDismissibleLayer(open, [...extraRefs, popoverRef], onClose, { onEscape });

  if (!open) {
    return null;
  }

  const panel = (
    <div
      ref={popoverRef}
      role={role}
      aria-label={ariaLabel}
      style={style}
      className={cn(
        portal ? "erp-theme fixed" : "absolute",
        "z-50 border border-line-strong bg-[var(--glass-strong)] shadow-[var(--shadow-dock)] backdrop-blur-xl",
        className,
      )}
    >
      {children}
    </div>
  );

  if (portal && typeof document !== "undefined") {
    return createPortal(panel, document.body);
  }

  return panel;
}
