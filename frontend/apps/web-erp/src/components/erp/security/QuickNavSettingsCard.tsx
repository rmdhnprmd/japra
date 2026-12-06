"use client";

import type { QuickNavSlotPreferenceDto, WorkspaceContextDto } from "@japra/api-contract";
import { LayoutGrid, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import {
  ErpButton,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";
import {
  isQuickNavIconKey,
  listSelectableQuickSlotOptions,
  resolveQuickSlotRoutes,
  type QuickNavIconKey,
  type SelectableQuickSlotOption,
} from "@/lib/workspace/nav/quickSlots";
import {
  resetQuickNavPreferences,
  updateQuickNavPreferences,
} from "@/lib/workspace/workspaceClient";
import { QuickNavPreview } from "./QuickNavPreview";
import { QuickNavSlotRow } from "./QuickNavSlotRow";

const SLOT_LIMIT = 4;

interface QuickNavSettingsCardProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

interface DraftSlot {
  key: string;
  icon: QuickNavIconKey;
}

function slotsEqual(a: ReadonlyArray<DraftSlot>, b: ReadonlyArray<DraftSlot>): boolean {
  if (a.length !== b.length) return false;
  return a.every((slot, i) => slot.key === b[i]?.key && slot.icon === b[i]?.icon);
}

/**
 * Configures up to 4 quick-navigation shortcut slots synchronized across desktop sidebar and mobile bar.
 */
export function QuickNavSettingsCard({
  context,
  selectedScope,
  onBeforeSubmit,
  onError,
  onSuccess,
}: QuickNavSettingsCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });

  const groups = useMemo(
    () => buildDdnsNavigation(context, selectedScope),
    [context, selectedScope],
  );

  const options = useMemo(() => listSelectableQuickSlotOptions(groups), [groups]);

  const optionByKey = useMemo(
    () => new Map<string, SelectableQuickSlotOption>(options.map((opt) => [opt.key, opt])),
    [options],
  );

  const groupedOptions = useMemo(() => {
    const map = new Map<string, SelectableQuickSlotOption[]>();
    for (const opt of options) {
      const list = map.get(opt.groupLabel) ?? [];
      list.push(opt);
      map.set(opt.groupLabel, list);
    }
    return Array.from(map.entries());
  }, [options]);

  const savedPreferences = context.user.quick_nav_slots ?? null;

  const initialSlots = useMemo<DraftSlot[]>(() => {
    return resolveQuickSlotRoutes(groups, SLOT_LIMIT, savedPreferences).map((slot) => ({
      key: slot.key,
      icon: slot.icon,
    }));
  }, [groups, savedPreferences]);

  const defaultSlots = useMemo<DraftSlot[]>(() => {
    return resolveQuickSlotRoutes(groups, SLOT_LIMIT, null).map((slot) => ({
      key: slot.key,
      icon: slot.icon,
    }));
  }, [groups]);

  const [draft, setDraft] = useState<DraftSlot[] | null>(null);
  const [openIconPickerIndex, setOpenIconPickerIndex] = useState<number | null>(null);
  const pickerContainerRef = useRef<HTMLDivElement | null>(null);

  const activeDraft = draft ?? initialSlots;

  useEffect(() => {
    if (openIconPickerIndex === null) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(event.target as Node)
      ) {
        setOpenIconPickerIndex(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenIconPickerIndex(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openIconPickerIndex]);

  const previewRoutes = useMemo(
    () => resolveQuickSlotRoutes(groups, SLOT_LIMIT, activeDraft),
    [groups, activeDraft],
  );

  const hasSavedCustom = Array.isArray(savedPreferences) && savedPreferences.length > 0;
  const isUnchanged = slotsEqual(activeDraft, initialSlots);
  const isAlreadyDefault = !hasSavedCustom && slotsEqual(activeDraft, defaultSlots);

  function handleMenuChange(index: number, nextKey: string) {
    const nextOption = optionByKey.get(nextKey);
    if (!nextOption) return;
    setDraft((prev) =>
      (prev ?? initialSlots).map((slot, i) =>
        i === index ? { key: nextOption.key, icon: nextOption.defaultIcon } : slot,
      ),
    );
  }

  function handleIconChange(index: number, nextIcon: QuickNavIconKey) {
    setDraft((prev) =>
      (prev ?? initialSlots).map((slot, i) => (i === index ? { ...slot, icon: nextIcon } : slot)),
    );
    setOpenIconPickerIndex(null);
  }

  function handleMoveSlot(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= activeDraft.length) return;
    setDraft((prev) => {
      const next = [...(prev ?? initialSlots)];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
    setOpenIconPickerIndex(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (isPending || isUnchanged || activeDraft.length === 0) return;

    const payload: QuickNavSlotPreferenceDto[] = activeDraft.map((slot) => ({
      key: slot.key,
      icon: isQuickNavIconKey(slot.icon) ? slot.icon : "dashboard",
    }));

    await runMutation(() => updateQuickNavPreferences(payload), {
      errorFallback: "Failed to save quick navigation preferences.",
      onError: (res) => onError(res.data, "Failed to save quick navigation preferences."),
      onSuccess: async () => {
        setDraft(null);
        await onSuccess("Quick navigation updated for desktop sidebar and mobile bottom bar.");
      },
    });
  }

  async function handleReset() {
    if (isPending || isAlreadyDefault) return;

    await runMutation(() => resetQuickNavPreferences(), {
      errorFallback: "Failed to reset quick navigation to default.",
      onError: (res) => onError(res.data, "Failed to reset quick navigation to default."),
      onSuccess: async () => {
        setDraft(null);
        await onSuccess("Quick navigation reset to default.");
      },
    });
  }

  return (
    <form onSubmit={handleSave}>
      <ErpFormSectionCard
        icon={LayoutGrid}
        title="Quick Navigation (Sidebar & Mobile Bottom Bar)"
        description="Choose up to 4 shortcut menus and icons synced across your desktop sidebar and mobile bottom bar."
        className="space-y-5"
      >
        <QuickNavPreview routes={previewRoutes} />

        <div className="space-y-3" ref={pickerContainerRef}>
          {activeDraft.map((slot, index) => {
            const selectedKeyValid = optionByKey.has(slot.key);
            const usedByOthersHrefs = new Set(
              activeDraft
                .filter((_, i) => i !== index)
                .map((other) => optionByKey.get(other.key)?.href)
                .filter((href): href is string => Boolean(href)),
            );

            return (
              <QuickNavSlotRow
                key={`slot-row-${index}`}
                index={index}
                totalSlots={activeDraft.length}
                slotKey={slot.key}
                icon={slot.icon}
                selectedKeyValid={selectedKeyValid}
                groupedOptions={groupedOptions}
                usedByOthersHrefs={usedByOthersHrefs}
                isPending={isPending}
                isPickerOpen={openIconPickerIndex === index}
                onMove={(dir) => handleMoveSlot(index, dir)}
                onMenuChange={(nextKey) => handleMenuChange(index, nextKey)}
                onTogglePicker={() =>
                  setOpenIconPickerIndex(openIconPickerIndex === index ? null : index)
                }
                onIconChange={(nextIcon) => handleIconChange(index, nextIcon)}
              />
            );
          })}
        </div>

        <p className="text-xs text-muted">
          Menus available depend on your role, active branch scope, and subscription plan. If a
          saved menu becomes unavailable later, it automatically falls back to a permitted default.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <ErpButton
            type="button"
            variant="surface"
            disabled={isPending || isAlreadyDefault}
            onClick={handleReset}
            className="min-h-9 gap-1.5"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Reset to Default
          </ErpButton>

          <ErpButton
            type="submit"
            variant="cta"
            disabled={isPending || isUnchanged || activeDraft.length === 0}
            className="min-h-9"
          >
            Save Changes
          </ErpButton>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
