"use client";

import type { LucideIcon } from "lucide-react";
import { MoreVertical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ErpRowActionItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  tone?: "default" | "accent" | "danger";
  disabled?: boolean;
  onSelect: () => void;
}

interface ErpRowActionMenuProps {
  ariaLabel: string;
  menuLabel?: string;
  title?: string;
  items: ErpRowActionItem[];
  disabled?: boolean;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  right: number;
}

const MENU_ITEM_ESTIMATED_HEIGHT = 38;
const MENU_PADDING_HEIGHT = 16;
const MENU_EDGE_GAP = 16;
const MENU_OFFSET = 6;

const ITEM_TONE_CLASSES: Record<NonNullable<ErpRowActionItem["tone"]>, string> = {
  default: "text-ink hover:bg-surface-2",
  accent: "text-accent hover:bg-accent/10",
  danger: "text-danger-ink hover:bg-danger-soft",
};

/**
 * Shared portal-backed 3-dots (`MoreVertical`) row action menu for ERP tables.
 */
export function ErpRowActionMenu({
  ariaLabel,
  menuLabel,
  title = "Row actions",
  items,
  disabled = false,
}: ErpRowActionMenuProps) {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!position) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setPosition(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPosition(null);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = () => {
      setPosition(null);
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [position]);

  const handleToggle = () => {
    if (disabled) return;
    if (position) {
      setPosition(null);
      return;
    }

    const buttonEl = triggerRef.current;
    if (!buttonEl) return;

    const rect = buttonEl.getBoundingClientRect();
    const right = Math.max(MENU_EDGE_GAP, window.innerWidth - rect.right);
    const estimatedHeight = items.length * MENU_ITEM_ESTIMATED_HEIGHT + MENU_PADDING_HEIGHT;
    const shouldOpenUpward = rect.bottom + MENU_OFFSET + estimatedHeight > window.innerHeight - MENU_EDGE_GAP;

    setPosition(
      shouldOpenUpward
        ? {
            bottom: window.innerHeight - rect.top + MENU_OFFSET,
            right,
          }
        : {
            top: rect.bottom + MENU_OFFSET,
            right,
          },
    );
  };

  const isOpen = position !== null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title={title}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line-strong p-2 text-ink transition hover:bg-surface-2 disabled:opacity-50 sm:min-h-8 sm:min-w-8 sm:p-1.5"
      >
        <MoreVertical className="size-4 sm:size-3.5" aria-hidden />
      </button>

      {position && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={menuLabel ?? ariaLabel}
              style={{
                top: position.top !== undefined ? `${position.top}px` : undefined,
                bottom: position.bottom !== undefined ? `${position.bottom}px` : undefined,
                right: `${position.right}px`,
              }}
              className="fixed z-40 min-w-[168px] rounded-xl border border-line-strong bg-surface p-1.5 shadow-xl"
            >
              {items.map((item, idx) => {
                const Icon = item.icon;
                const tone = item.tone ?? "default";
                const iconClass = tone === "default" ? "size-3.5 text-muted" : "size-3.5";

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={disabled || item.disabled}
                    onClick={() => {
                      setPosition(null);
                      item.onSelect();
                    }}
                    className={`${idx > 0 ? "mt-0.5 " : ""}flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-xs font-medium transition disabled:opacity-50 ${ITEM_TONE_CLASSES[tone]}`}
                  >
                    {Icon ? <Icon className={iconClass} aria-hidden /> : null}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
