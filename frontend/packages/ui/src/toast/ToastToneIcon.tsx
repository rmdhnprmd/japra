"use client";

import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { LoaderIcon } from "react-hot-toast";
import { TOAST_TONE_TOKENS } from "./toastConfig";
import type { ToastTone } from "./types";

interface ToastToneIconProps {
  tone: ToastTone;
}

export function ToastToneIcon({ tone }: ToastToneIconProps) {
  const tokens = TOAST_TONE_TOKENS[tone];

  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: "26px",
        height: "26px",
        borderRadius: "8px",
        flexShrink: 0,
        background: tokens.badgeBg,
        border: `1px solid ${tokens.badgeBorder}`,
        color: tokens.badgeInk,
      }}
    >
      {tone === "success" ? (
        <CheckCircle2 size={15} strokeWidth={2.2} />
      ) : tone === "error" ? (
        <XCircle size={15} strokeWidth={2.2} />
      ) : tone === "warning" ? (
        <AlertTriangle size={15} strokeWidth={2.2} />
      ) : tone === "loading" ? (
        <LoaderIcon
          primary="var(--accent)"
          secondary="var(--border-strong)"
        />
      ) : (
        <Info size={15} strokeWidth={2.2} />
      )}
    </span>
  );
}
