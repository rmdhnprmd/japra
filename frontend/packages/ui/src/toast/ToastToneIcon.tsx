"use client";

import { AlertCircle, AlertTriangle, Check, Info, Loader2 } from "lucide-react";
import { cn } from "../index";
import { TOAST_TONE_TOKENS } from "./toastConfig";
import type { ToastTone } from "./types";

interface ToastToneIconProps {
  tone: ToastTone;
  className?: string;
}

export function ToastToneIcon({ tone, className }: ToastToneIconProps) {
  const tokens = TOAST_TONE_TOKENS[tone];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
        tokens.iconSurfaceClass,
        className,
      )}
    >
      {tone === "success" ? (
        <Check className="size-3.5" strokeWidth={2.25} />
      ) : tone === "error" ? (
        <AlertCircle className="size-3.5" strokeWidth={2} />
      ) : tone === "warning" ? (
        <AlertTriangle className="size-3.5" strokeWidth={2} />
      ) : tone === "loading" ? (
        <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
      ) : (
        <Info className="size-3.5" strokeWidth={2} />
      )}
    </span>
  );
}
