"use client";

import { type RefObject, useRef } from "react";
import {
  useOverlayDismissAndScrollLock,
  useOverlayFocusManagement,
  useOverlayPresence,
} from "../hooks/useOverlayPresence";

export { useOverlayPresence, useOverlayTarget, type OverlayPresenceResult } from "../hooks/useOverlayPresence";

interface ErpModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  variant?: "center" | "command";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  panelClassName?: string;
  lockScroll?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export function ErpModal({
  open,
  onClose,
  onExited,
  variant = "center",
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = "",
  panelClassName = "",
  lockScroll = true,
  returnFocusRef,
  children,
}: ErpModalProps) {
  const exitMs = variant === "command" ? 160 : 170;
  const panelRef = useRef<HTMLDivElement>(null);
  const { shouldRender, dataState } = useOverlayPresence(open, exitMs, onExited);

  useOverlayDismissAndScrollLock(open, onClose, lockScroll);
  useOverlayFocusManagement(open, panelRef, returnFocusRef);

  if (!shouldRender) return null;

  const containerAlignment =
    variant === "command"
      ? "items-start justify-center px-4 pt-20"
      : "items-center justify-center p-4";
  const panelAnimClass = variant === "command" ? "erp-command-panel" : "erp-modal-panel";

  return (
    <div
      className="erp-overlay-root fixed inset-0 z-50 flex"
      data-state={dataState}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={`erp-overlay-backdrop fixed inset-0 bg-black/60 backdrop-blur-md ${backdropClassName}`}
        data-state={dataState}
        onClick={onClose}
        aria-hidden
      />
      <div className={`relative z-10 flex w-full ${containerAlignment} pointer-events-none`}>
        <div
          ref={panelRef}
          tabIndex={-1}
          className={`pointer-events-auto ${panelAnimClass} rounded-[22px] focus:outline-none ${panelClassName}`}
          data-state={dataState}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

interface ErpDrawerProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  side?: "left" | "right";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  rootClassName?: string;
  backdropClassName?: string;
  panelClassName?: string;
  lockScroll?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export function ErpDrawer({
  open,
  onClose,
  onExited,
  side = "right",
  ariaLabel,
  ariaLabelledBy,
  rootClassName = "",
  backdropClassName = "",
  panelClassName = "",
  lockScroll = true,
  returnFocusRef,
  children,
}: ErpDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { shouldRender, dataState } = useOverlayPresence(open, 200, onExited);

  useOverlayDismissAndScrollLock(open, onClose, lockScroll);
  useOverlayFocusManagement(open, panelRef, returnFocusRef);

  if (!shouldRender) return null;

  const isLeft = side === "left";
  const containerJustify = isLeft ? "justify-start" : "justify-end";
  const panelAnimClass = isLeft ? "erp-drawer-left" : "erp-drawer-right";

  return (
    <div
      className={`erp-overlay-root fixed inset-0 z-50 flex ${containerJustify} ${rootClassName}`}
      data-state={dataState}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <div
        className={`erp-overlay-backdrop fixed inset-0 bg-black/60 backdrop-blur-md ${backdropClassName}`}
        data-state={dataState}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative z-10 ${panelAnimClass} focus:outline-none ${panelClassName}`}
        data-state={dataState}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
