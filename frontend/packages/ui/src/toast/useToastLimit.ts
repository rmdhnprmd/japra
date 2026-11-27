"use client";

import { useEffect } from "react";
import toast, { useToasterStore } from "react-hot-toast";

/**
 * Automatically dismisses older visible toasts when active count exceeds `maxVisible`,
 * preventing notification flooding during rapid cashier or bulk ERP actions.
 */
export function useToastLimit(maxVisible: number) {
  const { toasts } = useToasterStore();

  useEffect(() => {
    if (maxVisible <= 0) return;

    toasts
      .filter((t) => t.visible)
      .filter((_, index) => index >= maxVisible)
      .forEach((t) => toast.dismiss(t.id));
  }, [toasts, maxVisible]);
}
