"use client";

import { memo } from "react";
import type { AuthPreviewPresetId } from "@/lib/auth/types";
import {
  DesignStatePreviewBar,
  type PreviewPresetOption,
} from "../primitives/DesignStatePreviewBar";

interface AuthPreviewBarProps {
  activePreset: AuthPreviewPresetId | null;
  onSelectPreset: (preset: AuthPreviewPresetId) => void;
  skeletonPinned?: boolean;
  onToggleSkeletonPin?: () => void;
  onReplaySkeleton?: () => void;
}

const PRESETS: ReadonlyArray<PreviewPresetOption<AuthPreviewPresetId>> = [
  { id: "auth-01", label: "AUTH-01 Email" },
  { id: "auth-01-sso-error", label: "403 SSO Error" },
  { id: "auth-02", label: "AUTH-02 Staff ID" },
  { id: "auth-02-rate-limit", label: "429 Rate Limit" },
  { id: "auth-02-hard-suspended", label: "403 Suspended" },
  { id: "auth-03-challenge", label: "AUTH-03 2FA" },
  { id: "auth-03-setup-nudge", label: "AUTH-03 Setup + 10 Codes" },
  { id: "auth-03-mfa-cooling", label: "403 MFA + PIN Cooling" },
];

export const AuthPreviewBar = memo(function AuthPreviewBar(props: AuthPreviewBarProps) {
  return (
    <DesignStatePreviewBar
      triggerLabel="Preview AUTH-01–03 States"
      presets={PRESETS}
      {...props}
    />
  );
});
