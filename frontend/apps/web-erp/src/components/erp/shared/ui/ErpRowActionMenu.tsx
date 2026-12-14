"use client";

import type { LucideIcon } from "lucide-react";
import { MoreVertical } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";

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
  triggerRef?: RefObject<HTMLButtonElement | null>;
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
  default: "text-ink hover:bg-surface-2 hover:text-ink",
  accent: "text-accent hover:bg-accent/10 hover:text-accent",
  danger: "text-danger-ink hover:bg-danger-soft hover:text-danger-ink",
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
  triggerRef,
}: ErpRowActionMenuProps) {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const internalTriggerRef = useRef<HTMLButtonElement | null>(null);
  const resolvedTriggerRef = triggerRef ?? internalTriggerRef;

  const isOpen = position !== null;

  const closeMenu = useCallback(() => setPosition(null), []);
  const handleEscape = () => {
    setPosition(null);
    resolvedTriggerRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleViewportChange = () => {
      setPosition(null);
    };

    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);

    return () => {
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (disabled) return;
    if (position) {
      setPosition(null);
      return;
    }

    const buttonEl = resolvedTriggerRef.current;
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

  return (
    <>
      <ErpButton
        ref={resolvedTriggerRef}
        variant="secondary"
        size="sm"
        rounded="lg"
        disabled={disabled}
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title={title}
        className="min-h-11 min-w-11 p-2 sm:min-h-8 sm:min-w-8 sm:p-1.5"
      >
        <MoreVertical className="size-4 sm:size-3.5" aria-hidden />
      </ErpButton>

      <ErpPopover
        open={isOpen}
        onClose={closeMenu}
        onEscape={handleEscape}
        dismissRefs={resolvedTriggerRef}
        portal
        role="menu"
        ariaLabel={menuLabel ?? ariaLabel}
        style={
          position
            ? {
                top: position.top !== undefined ? `${position.top}px` : undefined,
                bottom: position.bottom !== undefined ? `${position.bottom}px` : undefined,
                right: `${position.right}px`,
              }
            : undefined
        }
        className="z-40 flex w-max min-w-[176px] max-w-[260px] flex-col gap-0.5 rounded-[14px] p-1.5 shadow-xl"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const tone = item.tone ?? "default";
          const iconClass = tone === "default" ? "size-3.5 shrink-0 text-muted" : "size-3.5 shrink-0";

          return (
            <ErpButton
              key={item.id}
              variant="ghost"
              size="sm"
              rounded="lg"
              fullWidth
              role="menuitem"
              disabled={disabled || item.disabled}
              onClick={() => {
                setPosition(null);
                item.onSelect();
              }}
              className={`justify-start gap-2 whitespace-nowrap px-2.5 py-2 text-left ${ITEM_TONE_CLASSES[tone]}`}
            >
              {Icon ? <Icon className={iconClass} aria-hidden /> : null}
              <span className="truncate">{item.label}</span>
            </ErpButton>
          );
        })}
      </ErpPopover>
    </>
  );
}
