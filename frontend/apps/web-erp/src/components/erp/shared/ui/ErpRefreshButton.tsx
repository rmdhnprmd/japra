"use client";

import { notify } from "@japra/ui/toast";
import { Check, RefreshCw } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ErpButton, type ErpButtonVariant } from "@/components/erp/shared/forms/ErpFormButtons";
import { cn } from "@/lib/utils";

export interface ErpRefreshButtonProps {
  refreshing?: boolean;
  onClick: () => void | Promise<unknown>;
  disabled?: boolean;
  label?: ReactNode;
  refreshedLabel?: ReactNode;
  variant?: ErpButtonVariant;
  size?: "xs" | "sm" | "md" | "lg";
  rounded?: "lg" | "xl" | "full";
  ariaLabel?: string;
  title?: string;
  className?: string;
  showToast?: boolean;
  toastMessage?: string;
  toastId?: string;
}

const MIN_SPIN_MS = 450;
const DONE_FEEDBACK_MS = 1400;
const TOAST_DURATION_MS = 2200;

const ICON_ONLY_SIZE_CLASS: Record<NonNullable<ErpRefreshButtonProps["size"]>, string> = {
  xs: "size-6 px-0",
  sm: "size-8 px-0",
  md: "size-9 px-0",
  lg: "size-10 px-0",
};

/**
 * Standardized workspace toolbar refresh trigger with animated spinner,
 * completion checkmark, tactile press state, and deduplicated toast feedback.
 */
export function ErpRefreshButton({
  refreshing = false,
  onClick,
  disabled,
  label,
  refreshedLabel,
  variant = "secondary",
  size = "sm",
  rounded = "lg",
  ariaLabel,
  title,
  className,
  showToast = true,
  toastMessage = "Data refreshed",
  toastId = "erp-refresh-feedback",
}: ErpRefreshButtonProps) {
  const [minSpinActive, setMinSpinActive] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);
  const [asyncTick, setAsyncTick] = useState(0);

  const awaitingCompletionRef = useRef(false);
  const promiseSettledRef = useRef(true);
  const promiseSucceededRef = useRef(true);
  const minSpinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (minSpinTimerRef.current) clearTimeout(minSpinTimerRef.current);
      if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (
      !awaitingCompletionRef.current ||
      refreshing ||
      minSpinActive ||
      !promiseSettledRef.current
    ) {
      return;
    }

    awaitingCompletionRef.current = false;
    if (!promiseSucceededRef.current) {
      return;
    }

    setJustRefreshed(true);
    if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
    doneTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setJustRefreshed(false);
    }, DONE_FEEDBACK_MS);

    if (showToast) {
      notify.success(toastMessage, {
        id: toastId,
        duration: TOAST_DURATION_MS,
      });
    }
  }, [refreshing, minSpinActive, asyncTick, showToast, toastMessage, toastId]);

  const isSpinning = refreshing || minSpinActive;
  const accessibleLabel = ariaLabel ?? "Refresh";

  function handleClick() {
    if (Boolean(disabled) || isSpinning) return;

    if (doneTimerRef.current) {
      clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    setJustRefreshed(false);

    if (minSpinTimerRef.current) {
      clearTimeout(minSpinTimerRef.current);
    }
    awaitingCompletionRef.current = true;
    promiseSettledRef.current = true;
    promiseSucceededRef.current = true;
    setMinSpinActive(true);

    minSpinTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setMinSpinActive(false);
    }, MIN_SPIN_MS);

    const result = onClick();
    if (result != null && typeof (result as PromiseLike<unknown>).then === "function") {
      promiseSettledRef.current = false;
      (result as PromiseLike<unknown>).then(
        (val) => {
          promiseSucceededRef.current = val !== false;
          promiseSettledRef.current = true;
          if (mountedRef.current) setAsyncTick((n) => n + 1);
        },
        () => {
          promiseSucceededRef.current = false;
          promiseSettledRef.current = true;
          if (mountedRef.current) setAsyncTick((n) => n + 1);
        },
      );
    }
  }

  return (
    <ErpButton
      type="button"
      variant={variant}
      size={size}
      rounded={rounded}
      disabled={Boolean(disabled) || isSpinning}
      onClick={handleClick}
      aria-label={accessibleLabel}
      aria-busy={isSpinning || undefined}
      data-refreshed={justRefreshed ? "true" : undefined}
      title={title ?? accessibleLabel}
      className={cn(
        "active:scale-95 transition-all duration-150",
        justRefreshed &&
          (variant === "ghost"
            ? "text-positive"
            : "border-positive/40 text-positive"),
        !label && ICON_ONLY_SIZE_CLASS[size],
        className,
      )}
    >
      {justRefreshed && !isSpinning ? (
        <Check className="size-3.5 text-positive" aria-hidden />
      ) : (
        <RefreshCw
          className={cn("size-3.5 transition-transform", isSpinning && "animate-spin")}
          aria-hidden
        />
      )}
      {label ? (
        <span>{justRefreshed && refreshedLabel ? refreshedLabel : label}</span>
      ) : null}
    </ErpButton>
  );
}
