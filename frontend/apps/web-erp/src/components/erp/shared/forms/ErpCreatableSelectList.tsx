"use client";

import { Check, Plus } from "lucide-react";
import type { RefObject } from "react";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import { cn } from "@/lib/utils";
import type { PopoverCoords } from "./useCreatableSelectPopover";

interface ErpCreatableSelectListProps {
  open: boolean;
  coords: PopoverCoords | null;
  listboxId: string;
  ariaLabel: string;
  containerRef: RefObject<HTMLDivElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  filteredOptions: readonly string[];
  trimmedValue: string;
  canCreate: boolean;
  highlightedIndex: number;
  createPrefix: string;
  emptyMessage: string;
  onHighlight: (index: number) => void;
  onSelect: (value: string, isNew?: boolean) => void;
  onClose: () => void;
}

/**
 * Portaled option listbox and inline "create new" action rendered by `ErpCreatableSelect`.
 */
export function ErpCreatableSelectList({
  open,
  coords,
  listboxId,
  ariaLabel,
  containerRef,
  listRef,
  filteredOptions,
  trimmedValue,
  canCreate,
  highlightedIndex,
  createPrefix,
  emptyMessage,
  onHighlight,
  onSelect,
  onClose,
}: ErpCreatableSelectListProps) {
  return (
    <ErpPopover
      open={open}
      onClose={onClose}
      dismissRefs={containerRef}
      portal
      ariaLabel={ariaLabel}
      style={
        coords
          ? {
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
            }
          : undefined
      }
      className="z-[60] overflow-hidden rounded-xl p-1 shadow-xl"
    >
      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        style={coords ? { maxHeight: `${coords.maxHeight}px` } : undefined}
        className="overflow-y-auto"
      >
        {filteredOptions.map((option, idx) => {
          const isSelected = option.toLowerCase() === trimmedValue.toLowerCase();
          const isActive = idx === highlightedIndex;
          return (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={isSelected}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => onHighlight(idx)}
              onClick={() => onSelect(option)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition",
                isActive ? "bg-accent/12 text-ink" : "text-ink hover:bg-surface-2",
                isSelected && "font-semibold text-accent",
              )}
            >
              <span className="truncate">{option}</span>
              {isSelected ? <Check className="size-3.5 shrink-0 text-accent" aria-hidden /> : null}
            </button>
          );
        })}

        {canCreate ? (
          <button
            type="button"
            role="option"
            aria-selected={false}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => onHighlight(filteredOptions.length)}
            onClick={() => onSelect(trimmedValue, true)}
            className={cn(
              filteredOptions.length > 0 && "mt-1 border-t border-line/70 pt-2",
              "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-accent transition",
              highlightedIndex === filteredOptions.length ? "bg-accent/15" : "hover:bg-accent/10",
            )}
          >
            <Plus className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {createPrefix} &ldquo;{trimmedValue}&rdquo;
            </span>
          </button>
        ) : null}

        {filteredOptions.length === 0 && !canCreate ? (
          <p className="px-2.5 py-2 text-xs text-muted">{emptyMessage}</p>
        ) : null}
      </div>
    </ErpPopover>
  );
}
