"use client";

import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useRef } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { cn } from "@/lib/utils";
import {
  QUICK_NAV_ICON_OPTIONS,
  type QuickNavIconKey,
  type SelectableQuickSlotOption,
} from "@/lib/workspace/nav/quickSlots";

interface QuickNavSlotRowProps {
  index: number;
  totalSlots: number;
  slotKey: string;
  icon: QuickNavIconKey;
  selectedKeyValid: boolean;
  groupedOptions: ReadonlyArray<readonly [string, SelectableQuickSlotOption[]]>;
  usedByOthersHrefs: Set<string>;
  isPending: boolean;
  isPickerOpen: boolean;
  onMove: (direction: -1 | 1) => void;
  onMenuChange: (nextKey: string) => void;
  onTogglePicker: () => void;
  onClosePicker: () => void;
  onIconChange: (nextIcon: QuickNavIconKey) => void;
}

/**
 * Editable configuration row for a single quick-navigation slot (order controls, route selector, icon picker).
 */
export function QuickNavSlotRow({
  index,
  totalSlots,
  slotKey,
  icon,
  selectedKeyValid,
  groupedOptions,
  usedByOthersHrefs,
  isPending,
  isPickerOpen,
  onMove,
  onMenuChange,
  onTogglePicker,
  onClosePicker,
  onIconChange,
}: QuickNavSlotRowProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const iconLabel = QUICK_NAV_ICON_OPTIONS.find((opt) => opt.key === icon)?.label ?? icon;
  const selectId = `quick-nav-slot-${index}`;

  return (
    <div className="relative flex flex-col gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 sm:flex-row sm:items-center">
      <div className="flex items-center justify-between gap-3 sm:w-auto sm:shrink-0">
        <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-xs font-semibold text-ink">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-bold text-muted">
            {index + 1}
          </span>
          <span>Slot {index + 1}</span>
        </span>

        <div className="flex shrink-0 items-center gap-1.5">
          <ErpButton
            type="button"
            variant="surface"
            size="xs"
            onClick={() => onMove(-1)}
            disabled={isPending || index === 0}
            aria-label={`Move slot ${index + 1} up`}
            className="size-8 bg-surface px-0 py-0 text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="size-3.5" aria-hidden />
          </ErpButton>
          <ErpButton
            type="button"
            variant="surface"
            size="xs"
            onClick={() => onMove(1)}
            disabled={isPending || index === totalSlots - 1}
            aria-label={`Move slot ${index + 1} down`}
            className="size-8 bg-surface px-0 py-0 text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowDown className="size-3.5" aria-hidden />
          </ErpButton>
        </div>
      </div>

      <ErpFormField
        htmlFor={selectId}
        label={`Menu for slot ${index + 1}`}
        srOnlyLabel
        className="min-w-0 flex-1"
      >
        <ErpSelect
          id={selectId}
          noMargin
          value={selectedKeyValid ? slotKey : ""}
          disabled={isPending}
          onChange={(e) => onMenuChange(e.target.value)}
        >
          {groupedOptions.map(([groupLabel, groupItems]) => (
            <optgroup key={groupLabel} label={groupLabel}>
              {groupItems.map((opt) => {
                const takenByOther = opt.key !== slotKey && usedByOthersHrefs.has(opt.href);
                return (
                  <option key={opt.key} value={opt.key} disabled={takenByOther}>
                    {opt.label}
                    {takenByOther ? " (selected)" : ""}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </ErpSelect>
      </ErpFormField>

      <div className="relative sm:w-44 sm:shrink-0">
        <button
          ref={triggerRef}
          type="button"
          disabled={isPending}
          aria-expanded={isPickerOpen}
          aria-label={`Choose icon for slot ${index + 1}`}
          onClick={onTogglePicker}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:border-line-strong",
            isPickerOpen && "border-accent ring-2 ring-accent/20",
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <ErpSolidIcon name={icon} solid className="size-4 text-ink" />
            <span className="truncate">{iconLabel}</span>
          </span>
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 text-muted transition-transform",
              isPickerOpen && "rotate-180",
            )}
            aria-hidden
          />
        </button>

        <ErpPopover
          open={isPickerOpen}
          onClose={onClosePicker}
          dismissRefs={[triggerRef]}
          role="dialog"
          ariaLabel={`Icon picker for slot ${index + 1}`}
          className="right-0 mt-1.5 w-72 rounded-2xl p-2.5"
        >
          <p className="mb-2 px-1 text-[11px] font-semibold text-muted">
            Select icon for Slot {index + 1}
          </p>
          <div className="grid grid-cols-7 gap-1">
            {QUICK_NAV_ICON_OPTIONS.map((iconOpt) => {
              const isSelected = icon === iconOpt.key;
              return (
                <button
                  key={iconOpt.key}
                  type="button"
                  title={iconOpt.label}
                  aria-label={iconOpt.label}
                  aria-pressed={isSelected}
                  onClick={() => onIconChange(iconOpt.key)}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg transition",
                    isSelected
                      ? "bg-[var(--erp-lime)] text-[var(--erp-lime-ink)] shadow-sm"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <ErpSolidIcon name={iconOpt.key} solid className="size-4" />
                </button>
              );
            })}
          </div>
        </ErpPopover>
      </div>
    </div>
  );
}
