"use client";

import { X } from "lucide-react";
import toast, { resolveValue, ToastBar, type Toast } from "react-hot-toast";
import { TOAST_BAR_BASE_STYLE, TOAST_TONE_CLASSES, TOAST_TONE_TOKENS } from "./toastConfig";
import { ToastToneIcon } from "./ToastToneIcon";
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
  const tokens = TOAST_TONE_TOKENS[tone];

  return (
    <ToastBar
      toast={t}
      style={{
        ...TOAST_BAR_BASE_STYLE,
        borderLeft: `3px solid ${tokens.accentColor}`,
        ...t.style,
      }}
    >
      {() => (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            width: "100%",
            minWidth: 0,
          }}
        >
          {t.icon ? t.icon : <ToastToneIcon tone={tone} />}

          <div
            {...t.ariaProps}
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: "13px",
              color: "var(--text)",
              textAlign: "left",
            }}
          >
            {resolveValue(t.message, t)}
          </div>

          {t.type !== "loading" ? (
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              aria-label="Dismiss notification"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "26px",
                height: "26px",
                borderRadius: "7px",
                border: "none",
                background: "transparent",
                color: "var(--muted)",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <X size={14} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      )}
    </ToastBar>
  );
}
