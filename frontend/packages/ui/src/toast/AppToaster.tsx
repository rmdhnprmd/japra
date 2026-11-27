"use client";

import { Toaster } from "react-hot-toast";
import { cn } from "../index";
import {
  DEFAULT_MAX_VISIBLE_TOASTS,
  DEFAULT_TOASTER_Z_INDEX,
  DEFAULT_TOAST_GUTTER,
  TOAST_DURATIONS,
} from "./toastConfig";
import { ToastBarItem } from "./ToastBarItem";
import type { AppToasterProps } from "./types";
import { useToastLimit } from "./useToastLimit";

export function AppToaster({
  position = "top-right",
  zIndex = DEFAULT_TOASTER_Z_INDEX,
  maxVisible = DEFAULT_MAX_VISIBLE_TOASTS,
  gutter = DEFAULT_TOAST_GUTTER,
  containerStyle,
  containerClassName,
}: AppToasterProps) {
  useToastLimit(maxVisible);

  return (
    <Toaster
      position={position}
      gutter={gutter}
      containerClassName={cn("no-print", containerClassName)}
      containerStyle={{
        zIndex,
        ...containerStyle,
      }}
      toastOptions={{
        duration: TOAST_DURATIONS.default,
        success: { duration: TOAST_DURATIONS.success },
        error: { duration: TOAST_DURATIONS.error },
      }}
    >
      {(t) => <ToastBarItem t={t} />}
    </Toaster>
  );
}
