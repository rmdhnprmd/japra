"use client";

import { Check, RotateCcw } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { DashboardSaveStatus } from "./useDashboardPreferences";

interface CustomizeDrawerFooterProps {
  saveStatus: DashboardSaveStatus;
  isResetting: boolean;
  onResetToDefault: () => void;
  onClose: () => void;
}

/**
 * Sticky action footer for `DashboardCustomizeDrawer` with quiet reset and live save state.
 */
export function CustomizeDrawerFooter({
  saveStatus,
  isResetting,
  onResetToDefault,
  onClose,
}: CustomizeDrawerFooterProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line/80 bg-surface px-6 py-3.5">
      <ErpButton
        type="button"
        variant="ghost"
        size="sm"
        rounded="lg"
        disabled={isResetting}
        onClick={onResetToDefault}
        className="gap-1.5 px-2 text-muted hover:text-ink"
      >
        <RotateCcw className="size-3.5" aria-hidden />
        <span>{isResetting ? "Resetting..." : "Reset defaults"}</span>
      </ErpButton>

      <div className="flex items-center gap-3">
        <div aria-live="polite" className="min-w-[64px] text-right">
          {saveStatus === "saving" ? (
            <span className="text-xs text-muted">Saving...</span>
          ) : saveStatus === "saved" ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
              <Check className="size-3.5" aria-hidden />
              Saved
            </span>
          ) : saveStatus === "error" ? (
            <span className="text-xs font-medium text-danger">Save failed</span>
          ) : null}
        </div>

        <ErpButton
          type="button"
          variant="cta"
          size="sm"
          rounded="full"
          onClick={onClose}
          className="px-4"
        >
          Done
        </ErpButton>
      </div>
    </div>
  );
}
