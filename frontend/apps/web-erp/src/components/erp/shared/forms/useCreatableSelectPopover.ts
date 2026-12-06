"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";

export interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

const POPOVER_OFFSET = 6;
const POPOVER_MAX_HEIGHT = 224;
const VIEWPORT_PADDING = 12;

function deduplicateOptions(options: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of options) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

interface UseCreatableSelectPopoverParams {
  containerRef: RefObject<HTMLDivElement | null>;
  listRef: RefObject<HTMLDivElement | null>;
  options: readonly string[];
  value: string;
  disabled: boolean;
  onChange: (nextValue: string) => void;
  onCreateOption?: (newValue: string) => void;
}

/**
 * Manages option filtering, viewport-aware popover geometry, and keyboard navigation for `ErpCreatableSelect`.
 */
export function useCreatableSelectPopover({
  containerRef,
  listRef,
  options,
  value,
  disabled,
  onChange,
  onCreateOption,
}: UseCreatableSelectPopoverParams) {
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [filterActive, setFilterActive] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const isOpen = coords !== null && !disabled;

  const uniqueOptions = useMemo(() => deduplicateOptions(options), [options]);
  const trimmedValue = value.trim();
  const normalizedQuery = filterActive ? trimmedValue.toLowerCase() : "";

  const filteredOptions = useMemo(() => {
    if (!normalizedQuery) return uniqueOptions;
    return uniqueOptions.filter((option) =>
      option.toLowerCase().includes(normalizedQuery),
    );
  }, [uniqueOptions, normalizedQuery]);

  const hasExactMatch = useMemo(() => {
    if (!trimmedValue) return true;
    const lower = trimmedValue.toLowerCase();
    return uniqueOptions.some((option) => option.toLowerCase() === lower);
  }, [uniqueOptions, trimmedValue]);

  const canCreate = Boolean(trimmedValue) && !hasExactMatch;
  const totalItems = filteredOptions.length + (canCreate ? 1 : 0);

  const computeCoords = useCallback((): PopoverCoords | null => {
    const el = containerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      return null;
    }

    const spaceBelow = window.innerHeight - rect.bottom - POPOVER_OFFSET - VIEWPORT_PADDING;
    const spaceAbove = rect.top - POPOVER_OFFSET - VIEWPORT_PADDING;
    const openUpward = spaceBelow < 160 && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(POPOVER_MAX_HEIGHT, availableSpace));
    const width = Math.min(rect.width, window.innerWidth - VIEWPORT_PADDING * 2);
    const left = Math.max(
      VIEWPORT_PADDING,
      Math.min(rect.left, window.innerWidth - width - VIEWPORT_PADDING),
    );

    return openUpward
      ? {
          bottom: window.innerHeight - rect.top + POPOVER_OFFSET,
          left,
          width,
          maxHeight,
        }
      : {
          top: rect.bottom + POPOVER_OFFSET,
          left,
          width,
          maxHeight,
        };
  }, [containerRef]);

  const closeDropdown = useCallback(() => {
    setCoords(null);
    setFilterActive(false);
  }, []);

  const openDropdown = useCallback(
    (withFilter = false) => {
      if (disabled) return;
      setFilterActive(withFilter);
      setHighlightedIndex(0);
      setCoords(computeCoords());
    },
    [disabled, computeCoords],
  );

  const selectOption = useCallback(
    (selected: string, isNew = false) => {
      const normalized = selected.trim();
      if (isNew && normalized) {
        onCreateOption?.(normalized);
      }
      onChange(normalized);
      closeDropdown();
    },
    [onChange, onCreateOption, closeDropdown],
  );

  const updateFilterFromInput = useCallback(
    (nextRaw: string) => {
      setHighlightedIndex(0);
      if (!disabled) {
        setFilterActive(Boolean(nextRaw.trim()));
        setCoords(computeCoords());
      }
    },
    [disabled, computeCoords],
  );

  const resetFilterState = useCallback(() => {
    setFilterActive(false);
    setHighlightedIndex(0);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleScrollOrResize = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && listRef.current?.contains(target)) {
        return;
      }
      setCoords(computeCoords());
    };

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        closeDropdown();
      }
    };

    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    document.addEventListener("keydown", handleCaptureKeyDown, true);

    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      document.removeEventListener("keydown", handleCaptureKeyDown, true);
    };
  }, [isOpen, computeCoords, closeDropdown, listRef]);

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        return;
      }
      if (totalItems > 0) {
        setHighlightedIndex((prev) => (prev + 1) % totalItems);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openDropdown(false);
        return;
      }
      if (totalItems > 0) {
        setHighlightedIndex((prev) => (prev - 1 + totalItems) % totalItems);
      }
      return;
    }

    if (event.key === "Enter" && isOpen) {
      if (totalItems === 0) return;
      event.preventDefault();
      const safeIndex = Math.min(highlightedIndex, totalItems - 1);
      if (safeIndex < filteredOptions.length) {
        selectOption(filteredOptions[safeIndex]);
      } else if (canCreate) {
        selectOption(trimmedValue, true);
      }
      return;
    }

    if (event.key === "Tab" && isOpen) {
      closeDropdown();
    }
  }

  return {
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
  };
}
