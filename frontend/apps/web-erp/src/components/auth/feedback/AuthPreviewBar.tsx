"use client";

import { memo, useState } from "react";
import { ChevronDown, ChevronUp, Eye, Layers, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AuthPreviewPresetId } from "@/lib/auth/types";

interface AuthPreviewBarProps {
  activePreset: AuthPreviewPresetId | null;
  onSelectPreset: (preset: AuthPreviewPresetId) => void;
  skeletonPinned?: boolean;
  onToggleSkeletonPin?: () => void;
  onReplaySkeleton?: () => void;
}

const PRESETS: ReadonlyArray<{ id: AuthPreviewPresetId; label: string }> = [
  { id: "auth-01", label: "AUTH-01 Email" },
  { id: "auth-01-sso-error", label: "403 SSO Error" },
  { id: "auth-02", label: "AUTH-02 Staff ID" },
  { id: "auth-02-rate-limit", label: "429 Rate Limit" },
  { id: "auth-02-hard-suspended", label: "403 Suspended" },
  { id: "auth-03-challenge", label: "AUTH-03 2FA" },
  { id: "auth-03-setup-nudge", label: "AUTH-03 Setup + 10 Codes" },
  { id: "auth-03-mfa-cooling", label: "403 MFA + PIN Cooling" },
];

export const AuthPreviewBar = memo(function AuthPreviewBar({
  activePreset,
  onSelectPreset,
  skeletonPinned = false,
  onToggleSkeletonPin,
  onReplaySkeleton,
}: AuthPreviewBarProps) {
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
          <span>Preview AUTH-01–03 States</span>
          <ChevronUp className="size-3.5 text-muted" aria-hidden />
        </button>
      )}
    </div>
  );
});

