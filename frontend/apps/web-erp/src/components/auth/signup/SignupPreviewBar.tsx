"use client";

import { memo, useState } from "react";
import { ChevronDown, ChevronUp, Eye, Layers, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SignupPreviewPresetId } from "./signupPreviewPresets";

interface SignupPreviewBarProps {
  activePreset: SignupPreviewPresetId | null;
  onSelectPreset: (preset: SignupPreviewPresetId) => void;
  skeletonPinned?: boolean;
  onToggleSkeletonPin?: () => void;
  onReplaySkeleton?: () => void;
}

const PRESETS: ReadonlyArray<{ id: SignupPreviewPresetId; label: string }> = [
  { id: "signup-01", label: "SIGNUP-01 Trial" },
  { id: "signup-01-business", label: "Business Plan" },
  { id: "signup-01-conflict", label: "409 Email Guard" },
  { id: "signup-01-rate-limit", label: "429 Rate Limit" },
  { id: "signup-01-handoff", label: "201 Handoff Card" },
];

export const SignupPreviewBar = memo(function SignupPreviewBar({
  activePreset,
  onSelectPreset,
  skeletonPinned = false,
  onToggleSkeletonPin,
  onReplaySkeleton,
}: SignupPreviewBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="fixed right-4 bottom-4 z-40 max-w-[calc(100vw-2rem)]">
      {expanded ? (
        <div className="w-[340px] rounded-xl border border-line-strong bg-surface p-3 shadow-[var(--shadow-glass)]">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-ink">
              <Layers className="size-3.5 text-accent" aria-hidden />
              DESIGN STATE PREVIEW
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex size-6 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="Collapse preview bar"
            >
              <ChevronDown className="size-4" aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={cn(
                  "rounded-md border px-2 py-1.5 text-left font-mono text-[10.5px] transition-colors",
                  activePreset === preset.id
                    ? "border-accent bg-tint-lavender font-semibold text-[var(--tint-ink-lavender)]"
                    : "border-line bg-bg/60 text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {onReplaySkeleton || onToggleSkeletonPin ? (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2.5">
              {onReplaySkeleton ? (
                <button
                  type="button"
                  onClick={onReplaySkeleton}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-line bg-bg/60 px-2 py-1.5 font-mono text-[10.5px] font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
                >
                  <RotateCcw className="size-3 text-accent" aria-hidden />
                  <span>Replay Skeleton</span>
                </button>
              ) : null}
              {onToggleSkeletonPin ? (
                <button
                  type="button"
                  aria-pressed={skeletonPinned}
                  onClick={onToggleSkeletonPin}
                  className={cn(
                    "inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 font-mono text-[10.5px] transition-colors",
                    skeletonPinned
                      ? "border-accent bg-tint-lavender font-semibold text-[var(--tint-ink-lavender)]"
                      : "border-line bg-bg/60 font-medium text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  <Eye className="size-3" aria-hidden />
                  <span>Hold Skeleton</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3.5 py-2 font-mono text-[11px] font-medium text-ink shadow-[var(--shadow-glass)] transition-colors hover:border-accent"
        >
          <Layers className="size-3.5 text-accent" aria-hidden />
          <span>Preview SIGNUP-01 States</span>
          <ChevronUp className="size-3.5 text-muted" aria-hidden />
        </button>
      )}
    </div>
  );
});

