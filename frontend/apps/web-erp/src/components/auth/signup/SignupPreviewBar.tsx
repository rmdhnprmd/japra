"use client";

import { memo } from "react";
import {
  DesignStatePreviewBar,
  type PreviewPresetOption,
} from "../primitives/DesignStatePreviewBar";
import type { SignupPreviewPresetId } from "./signupPreviewPresets";

interface SignupPreviewBarProps {
  activePreset: SignupPreviewPresetId | null;
  onSelectPreset: (preset: SignupPreviewPresetId) => void;
  skeletonPinned?: boolean;
  onToggleSkeletonPin?: () => void;
  onReplaySkeleton?: () => void;
}

const PRESETS: ReadonlyArray<PreviewPresetOption<SignupPreviewPresetId>> = [
  { id: "signup-01", label: "SIGNUP-01 Trial" },
  { id: "signup-01-business", label: "Business Plan" },
  { id: "signup-01-conflict", label: "409 Email Guard" },
  { id: "signup-01-rate-limit", label: "429 Rate Limit" },
  { id: "signup-01-handoff", label: "201 Handoff Card" },
];

export const SignupPreviewBar = memo(function SignupPreviewBar(props: SignupPreviewBarProps) {
  return (
    <DesignStatePreviewBar
      triggerLabel="Preview SIGNUP-01 States"
      presets={PRESETS}
      {...props}
    />
  );
});
