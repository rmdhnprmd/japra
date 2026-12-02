"use client";

import { PackageCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ErpButton, ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { cn } from "@/lib/utils";

interface ErpInspectionLinesSectionProps {
  title: string;
  description: string;
  showBulkActions: boolean;
  emptyMessage: string | null;
  onFillRemaining: () => void;
  onClearQty: () => void;
  children?: ReactNode;
}

/**
 * Shared inspection/dispatch section card with Fill Remaining / Zero All controls
 * used by GRN receiving and Delivery Order dispatch editors.
 */
export function ErpInspectionLinesSection({
  title,
  description,
  showBulkActions,
  emptyMessage,
  onFillRemaining,
  onClearQty,
  children,
}: ErpInspectionLinesSectionProps) {
  return (
    <ErpFormSectionCard
      icon={PackageCheck}
      title={title}
      description={description}
      actions={
        showBulkActions ? (
          <div className="flex items-center gap-2">
            <ErpButton
              variant="secondary"
              size="sm"
              onClick={onFillRemaining}
              className="px-2.5 py-1 text-[11px]"
            >
              Fill Remaining
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              onClick={onClearQty}
              className="px-2.5 py-1 text-[11px] text-muted"
            >
              Zero All
            </ErpButton>
          </div>
        ) : null
      }
    >
      {emptyMessage ? (
        <ErpStatusBox
          message={emptyMessage}
          className="mt-4 rounded-xl bg-bg/60 p-6 shadow-none"
        />
      ) : (
        <div className="mt-4 space-y-3">{children}</div>
      )}
    </ErpFormSectionCard>
  );
}

interface ErpInspectionRowShellProps {
  isOver?: boolean;
  overWarning?: ReactNode;
  children: ReactNode;
}

/**
 * Shared row card shell for line-level quantity inspection with semantic over-limit alert styling.
 */
export function ErpInspectionRowShell({
  isOver = false,
  overWarning,
  children,
}: ErpInspectionRowShellProps) {
  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 transition",
        isOver ? "border-danger-border bg-danger-soft" : "border-line bg-bg/60",
      )}
    >
      {children}
      {isOver && overWarning ? (
        <p className="mt-2 text-[11px] font-medium text-danger-ink">{overWarning}</p>
      ) : null}
    </div>
  );
}
