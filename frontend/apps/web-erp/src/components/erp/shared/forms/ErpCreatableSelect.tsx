"use client";

import { ChevronDown, X } from "lucide-react";
import { useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { ErpCreatableSelectList } from "./ErpCreatableSelectList";
import {
  erpControlClasses,
  type FieldRadius,
  type FieldSize,
} from "./ErpFormField";
import { useCreatableSelectPopover } from "./useCreatableSelectPopover";

export interface ErpCreatableSelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (nextValue: string) => void;
  options: readonly string[];
  onCreateOption?: (newValue: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  createPrefix?: string;
  ariaLabel?: string;
  disabled?: boolean;
  required?: boolean;
  maxLength?: number;
  sizeVariant?: FieldSize;
  rounded?: FieldRadius;
  noMargin?: boolean;
  className?: string;
}

/**
 * Reusable searchable + creatable combobox input matching `ErpInput` styling.
 * Uses a portaled `ErpPopover` so options are never clipped inside scrollable modals.
 */
export function ErpCreatableSelect({
  id,
  name,
  value,
  onChange,
  options,
  onCreateOption,
  placeholder = "Select or type to add...",
  emptyMessage = "No matching options.",
  createPrefix = "Add",
  ariaLabel,
  disabled = false,
  required = false,
  maxLength = 100,
  sizeVariant = "default",
  rounded = "lg",
  noMargin = false,
  className,
}: ErpCreatableSelectProps) {
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const {
    coords,
    isOpen,
    trimmedValue,
    filteredOptions,
    canCreate,
    highlightedIndex,
    setHighlightedIndex,
    openDropdown,
    closeDropdown,
    selectOption,
    updateFilterFromInput,
    resetFilterState,
    handleInputKeyDown,
  } = useCreatableSelectPopover({
    containerRef,
    listRef,
    options,
    value,
    disabled,
    onChange,
    onCreateOption,
  });

  return (
    <div ref={containerRef} className={cn(!noMargin && "mt-1", "relative")}>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-label={ariaLabel}
          disabled={disabled}
          required={required}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onFocus={() => openDropdown(false)}
          onClick={() => {
            if (!isOpen) openDropdown(false);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            updateFilterFromInput(e.target.value);
          }}
          onKeyDown={handleInputKeyDown}
          className={erpControlClasses({
            sizeVariant,
            rounded,
            noMargin: true,
            className: cn(value && !disabled ? "pr-14" : "pr-8", className),
          })}
        />

        <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
          {value && !disabled ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange("");
                resetFilterState();
                inputRef.current?.focus();
              }}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Toggle options"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isOpen) {
                closeDropdown();
              } else {
                inputRef.current?.focus();
                openDropdown(false);
              }
            }}
            className="inline-flex size-6 items-center justify-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            <ChevronDown
              className={cn("size-3.5 transition-transform", isOpen && "rotate-180")}
              aria-hidden
            />
          </button>
        </div>
      </div>

      <ErpCreatableSelectList
        open={isOpen}
        coords={coords}
        listboxId={listboxId}
        ariaLabel={ariaLabel ?? placeholder}
        containerRef={containerRef}
        listRef={listRef}
        filteredOptions={filteredOptions}
        trimmedValue={trimmedValue}
        canCreate={canCreate}
        highlightedIndex={highlightedIndex}
        createPrefix={createPrefix}
        emptyMessage={emptyMessage}
        onHighlight={setHighlightedIndex}
        onSelect={selectOption}
        onClose={closeDropdown}
      />
    </div>
  );
}
