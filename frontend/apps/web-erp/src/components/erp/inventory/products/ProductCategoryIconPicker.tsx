"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import {
  CategoryPresetIcon,
  PRODUCT_CATEGORY_PRESETS,
  getCategoryPreset,
  type ProductCategoryIconGroup,
} from "@japra/ui/product";
import { useState } from "react";
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpSegmentedControl";
import { cn } from "@/lib/utils";

type IconGroupFilter = "all" | ProductCategoryIconGroup;

const GROUP_OPTIONS: ReadonlyArray<ErpSegmentedOption<IconGroupFilter>> = [
  { value: "all", label: "All" },
  { value: "fnb", label: "F&B" },
  { value: "non_fnb", label: "Non-F&B" },
];

interface ProductCategoryIconPickerProps {
  value: ProductCategoryIconKey;
  disabled?: boolean;
  onChange: (key: ProductCategoryIconKey) => void;
}

/**
 * Curated icon & pastel gradient preset picker with F&B / Non-F&B filtering.
 */
export function ProductCategoryIconPicker({
  value,
  disabled = false,
  onChange,
}: ProductCategoryIconPickerProps) {
  const [groupFilter, setGroupFilter] = useState<IconGroupFilter>("all");
  const [prevValue, setPrevValue] = useState<ProductCategoryIconKey>(value);

  if (value !== prevValue) {
    setPrevValue(value);
    if (groupFilter !== "all" && getCategoryPreset(value).group !== groupFilter) {
      setGroupFilter("all");
    }
  }

  const visiblePresets =
    groupFilter === "all"
      ? PRODUCT_CATEGORY_PRESETS
      : PRODUCT_CATEGORY_PRESETS.filter((preset) => preset.group === groupFilter);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink">Icon &amp; Accent</span>
        <ErpSegmentedControl
          ariaLabel="Filter category icons by sector"
          options={GROUP_OPTIONS}
          value={groupFilter}
          onChange={setGroupFilter}
          size="sm"
          disabled={disabled}
          className="w-auto min-w-[180px]"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {visiblePresets.map((preset) => {
          const selected = preset.key === value;
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(preset.key)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55",
                selected
                  ? "border-accent bg-accent-soft/45 text-ink ring-1 ring-accent/20"
                  : "border-line/80 bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-lg shadow-2xs"
                style={{ backgroundImage: preset.gradient }}
              >
                <CategoryPresetIcon iconKey={preset.key} className="size-3.5" />
              </span>
              <span className="min-w-0 truncate text-[11.5px] font-medium">
                {preset.labelEn}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
