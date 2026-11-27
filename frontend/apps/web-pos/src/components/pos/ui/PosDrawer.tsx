"use client";

import { cn } from "@japra/ui";
import type { ReactNode } from "react";
import { useEscapeAndScrollLock, usePosOverlayPresence } from "./usePosOverlayPresence";

interface PosDrawerProps {
  open: boolean;
  onClose: () => void;
  side?: "left" | "bottom";
  ariaLabel: string;
  rootClassName?: string;
  panelClassName?: string;
  children: ReactNode;
}

export function PosDrawer({
  open,
  onClose,
  side = "left",
  ariaLabel,
  rootClassName,
  panelClassName,
  children,
}: PosDrawerProps) {
  const { shouldRender, dataState } = usePosOverlayPresence(open, 180);
  useEscapeAndScrollLock(open, onClose, true);

  if (!shouldRender) return null;

  return (
    <div
      className={cn(
        "no-print fixed inset-0 z-50 flex",
        side === "bottom" ? "items-end" : "justify-start",
        rootClassName,
      )}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        data-state={dataState}
        onClick={onClose}
        className="pos-overlay-backdrop fixed inset-0 bg-[var(--overlay-backdrop)] backdrop-blur-sm"
      />
      <div
        data-state={dataState}
        className={cn(
          "relative z-10 flex flex-col bg-glass-strong shadow-[var(--shadow-elevated)] backdrop-blur-md",
          side === "bottom"
            ? "pos-drawer-bottom max-h-[88svh] w-full rounded-t-[var(--r-panel)] border-t border-line-strong"
            : "pos-drawer-left h-full w-80 max-w-[88vw] border-r border-line bg-[var(--sidebar-bg)]",
          panelClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
