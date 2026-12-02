"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Eye, Layers, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { AuthButton } from "./AuthButton";

export interface PreviewPresetOption<TPreset extends string> {
  id: TPreset;
  label: string;
}

export interface DesignStatePreviewBarProps<TPreset extends string> {
  triggerLabel: string;
  presets: ReadonlyArray<PreviewPresetOption<TPreset>>;
  activePreset: TPreset | null;
  onSelectPreset: (preset: TPreset) => void;
  skeletonPinned?: boolean;
  onToggleSkeletonPin?: () => void;
  onReplaySkeleton?: () => void;
}

function PreviewChipButton({
  active = false,
  ariaPressed,
  onClick,
  className,
  children,
}: {
  active?: boolean;
  ariaPressed?: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AuthButton
      variant="ghost"
      size="xs"
      aria-pressed={ariaPressed}
      onClick={onClick}
      className={cn(
        "rounded-md border px-2 py-1.5 font-mono text-[10.5px]",
        active
          ? "border-accent bg-tint-lavender font-semibold text-[var(--tint-ink-lavender)] hover:bg-tint-lavender hover:text-[var(--tint-ink-lavender)]"
          : "border-line bg-bg/60 font-medium text-muted hover:border-line-strong hover:bg-bg/60 hover:text-ink",
        className,
      )}
    >
      {children}
    </AuthButton>
  );
}

/** Floating bottom-right drawer for toggling design/error/skeleton preview states. */
export function DesignStatePreviewBar<TPreset extends string>({
  triggerLabel,
  presets,
  activePreset,
  onSelectPreset,
  skeletonPinned = false,
  onToggleSkeletonPin,
  onReplaySkeleton,
}: DesignStatePreviewBarProps<TPreset>) {
  const [expanded, setExpanded] = useState(false);

  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  return (
    <div className="fixed right-4 bottom-4 z-40 max-w-[calc(100vw-2rem)]">
      {expanded ? (
        <div className="w-[340px] rounded-xl border border-line-strong bg-surface p-3 shadow-[var(--shadow-glass)]">
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold text-ink">
              <Layers className="size-3.5 text-accent" aria-hidden />
              DESIGN STATE PREVIEW
            </span>
            <AuthButton
              variant="ghost"
              size="icon"
              onClick={() => setExpanded(false)}
              aria-label="Collapse preview bar"
            >
              <ChevronDown className="size-4" aria-hidden />
            </AuthButton>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {presets.map((preset) => (
              <PreviewChipButton
                key={preset.id}
                active={activePreset === preset.id}
                onClick={() => onSelectPreset(preset.id)}
                className={cn(
                  "justify-start text-left whitespace-normal",
                  activePreset !== preset.id && "font-normal",
                )}
              >
                {preset.label}
              </PreviewChipButton>
            ))}
          </div>

          {onReplaySkeleton || onToggleSkeletonPin ? (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2.5">
              {onReplaySkeleton ? (
                <PreviewChipButton
                  onClick={onReplaySkeleton}
                  className="flex-1 gap-1.5 text-ink hover:bg-surface-2"
                >
                  <RotateCcw className="size-3 text-accent" aria-hidden />
                  <span>Replay Skeleton</span>
                </PreviewChipButton>
              ) : null}
              {onToggleSkeletonPin ? (
                <PreviewChipButton
                  active={skeletonPinned}
                  ariaPressed={skeletonPinned}
                  onClick={onToggleSkeletonPin}
                  className="flex-1 gap-1.5"
                >
                  <Eye className="size-3" aria-hidden />
                  <span>Hold Skeleton</span>
                </PreviewChipButton>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <AuthButton
          variant="secondary"
          size="xs"
          onClick={() => setExpanded(true)}
          className="gap-2 rounded-full px-3.5 py-2 font-mono text-[11px] shadow-[var(--shadow-glass)] hover:border-accent hover:bg-surface"
        >
          <Layers className="size-3.5 text-accent" aria-hidden />
          <span>{triggerLabel}</span>
          <ChevronUp className="size-3.5 text-muted" aria-hidden />
        </AuthButton>
      )}
    </div>
  );
}
