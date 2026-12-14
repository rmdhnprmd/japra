"use client";

import { AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react";
import type { UniqueCodeCheckState } from "@/components/erp/shared/hooks/useUniqueCodeCheck";

export interface ErpCodeStatusBadgeProps {
  mode: "create" | "edit";
  codeCheck?: UniqueCodeCheckState;
}

/**
 * Reusable inline status badge for master-record code inputs (Customer Code, Supplier Code).
 * Shows a "Permanent" lock indicator in edit mode, or live uniqueness check states in create mode.
 */
export function ErpCodeStatusBadge({
  mode,
  codeCheck,
}: ErpCodeStatusBadgeProps) {
  if (mode === "edit") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
        <Lock className="size-3" aria-hidden />
        Permanent
      </span>
    );
  }

  if (
    !codeCheck ||
    codeCheck.status === "idle" ||
    codeCheck.status === "error"
  ) {
    return null;
  }

  if (codeCheck.isChecking) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
        <Loader2 className="size-3 animate-spin" aria-hidden />
        Checking…
      </span>
    );
  }

  if (codeCheck.isTaken) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-danger">
        <AlertCircle className="size-3" aria-hidden />
        Already in use
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 className="size-3" aria-hidden />
      Available
    </span>
  );
}
