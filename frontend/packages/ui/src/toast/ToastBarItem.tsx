"use client";

import toast, { resolveValue, ToastBar, type Toast } from "react-hot-toast";
import { ToastCard } from "./ToastCard";
import { TOAST_BAR_RESET_STYLE, TOAST_TONE_CLASSES } from "./toastConfig";
import type { ToastTone } from "./types";

function resolveToastTone(t: Toast): ToastTone {
  if (t.type === "success") return "success";
  if (t.type === "error") return "error";
  if (t.type === "loading") return "loading";
  if (t.className?.includes(TOAST_TONE_CLASSES.warning)) return "warning";
  if (t.className?.includes(TOAST_TONE_CLASSES.info)) return "info";
  return "default";
}

interface ToastBarItemProps {
  t: Toast;
}

export function ToastBarItem({ t }: ToastBarItemProps) {
  if (t.type === "custom") {
    return <>{resolveValue(t.message, t)}</>;
  }

  const tone = resolveToastTone(t);

  return (
    <ToastBar toast={t} style={TOAST_BAR_RESET_STYLE}>
      {() => (
        <ToastCard
          tone={tone}
          icon={t.icon}
          ariaProps={t.ariaProps}
          style={t.style}
          onDismiss={t.type !== "loading" ? () => toast.dismiss(t.id) : undefined}
        >
          {resolveValue(t.message, t)}
        </ToastCard>
      )}
    </ToastBar>
  );
}
