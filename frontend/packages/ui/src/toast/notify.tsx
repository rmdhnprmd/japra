"use client";

import toast, { type Renderable, type ToastOptions } from "react-hot-toast";
import { TOAST_DURATIONS, TOAST_TONE_CLASSES } from "./toastConfig";
import { ToastMessageBody } from "./ToastMessageBody";
import type { NotifyOptions, NotifyPromiseMessages } from "./types";

function normalizeMessage(message: string): string | null {
  const trimmed = message.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildContent(message: string, description?: string): Renderable {
  if (!description) {
    return <ToastMessageBody title={message} />;
  }
  return <ToastMessageBody title={message} description={description} />;
}

function buildToastOptions(
  defaultDuration: number | undefined,
  options?: NotifyOptions,
  extra?: Partial<ToastOptions>,
): ToastOptions {
  return {
    ...(options?.id ? { id: options.id } : {}),
    ...(options?.position ? { position: options.position } : {}),
    duration: options?.duration ?? defaultDuration,
    ...extra,
  };
}

export const notify = {
  success(message: string, options?: NotifyOptions): string | null {
    const clean = normalizeMessage(message);
    if (!clean) return null;
    return toast.success(
      buildContent(clean, options?.description),
      buildToastOptions(TOAST_DURATIONS.success, options, {
        ariaProps: { role: "status", "aria-live": "polite" },
      }),
    );
  },

  error(message: string, options?: NotifyOptions): string | null {
    const clean = normalizeMessage(message);
    if (!clean) return null;
    return toast.error(
      buildContent(clean, options?.description),
      buildToastOptions(TOAST_DURATIONS.error, options, {
        ariaProps: { role: "alert", "aria-live": "assertive" },
      }),
    );
  },

  warning(message: string, options?: NotifyOptions): string | null {
    const clean = normalizeMessage(message);
    if (!clean) return null;
    return toast(
      buildContent(clean, options?.description),
      buildToastOptions(TOAST_DURATIONS.warning, options, {
        className: TOAST_TONE_CLASSES.warning,
        ariaProps: { role: "alert", "aria-live": "polite" },
      }),
    );
  },

  info(message: string, options?: NotifyOptions): string | null {
    const clean = normalizeMessage(message);
    if (!clean) return null;
    return toast(
      buildContent(clean, options?.description),
      buildToastOptions(TOAST_DURATIONS.info, options, {
        className: TOAST_TONE_CLASSES.info,
        ariaProps: { role: "status", "aria-live": "polite" },
      }),
    );
  },

  loading(message: string, options?: NotifyOptions): string | null {
    const clean = normalizeMessage(message);
    if (!clean) return null;
    return toast.loading(
      buildContent(clean, options?.description),
      buildToastOptions(Infinity, options, {
        ariaProps: { role: "status", "aria-live": "polite" },
      }),
    );
  },

  promise<T>(
    promise: Promise<T> | (() => Promise<T>),
    messages: NotifyPromiseMessages<T>,
    options?: Omit<NotifyOptions, "description">,
  ): Promise<T> {
    return toast.promise(
      promise,
      {
        loading: <ToastMessageBody title={messages.loading} />,
        success: (value) => (
          <ToastMessageBody
            title={typeof messages.success === "function" ? messages.success(value) : messages.success}
          />
        ),
        error: (err) => (
          <ToastMessageBody
            title={typeof messages.error === "function" ? messages.error(err) : messages.error}
          />
        ),
      },
      {
        ...(options?.id ? { id: options.id } : {}),
        ...(options?.position ? { position: options.position } : {}),
        success: { duration: options?.duration ?? TOAST_DURATIONS.success },
        error: { duration: options?.duration ?? TOAST_DURATIONS.error },
      },
    );
  },

  dismiss(toastId?: string): void {
    toast.dismiss(toastId);
  },

  dismissAll(): void {
    toast.dismissAll();
  },
};
