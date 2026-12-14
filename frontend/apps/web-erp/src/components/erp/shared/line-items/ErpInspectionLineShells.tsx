"use client";

import { PackageCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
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
  variant?: "card" | "sheet";
  disabled?: boolean;
  children?: ReactNode;
}

/**
 * Shared inspection/dispatch section with Fill Remaining / Zero All controls
 * used by GRN receiving and Delivery Order dispatch editors.
 */
export function ErpInspectionLinesSection({
  title,
  description,
  showBulkActions,
  emptyMessage,
  onFillRemaining,
  onClearQty,
  variant = "card",
  disabled = false,
  children,
}: ErpInspectionLinesSectionProps) {
  if (variant === "sheet") {
    return (
      <ErpSplitFormSection
        title={title}
        description={description}
        actions={
          showBulkActions ? (
            <div className="flex items-center gap-2">
              <ErpButton
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={disabled}
                onClick={onFillRemaining}
                className="bg-surface px-3 text-[11px]"
              >
                Fill Remaining
              </ErpButton>
              <ErpButton
                variant="secondary"
                size="sm"
                rounded="lg"
                disabled={disabled}
                onClick={onClearQty}
                className="bg-surface px-3 text-[11px] text-muted"
              >
                Zero All
              </ErpButton>
            </div>
          ) : null
        }
      >
        {emptyMessage ? (
          <div className="rounded-xl border border-dashed border-line bg-bg/35 px-5 py-8 text-center text-xs text-muted">
            {emptyMessage}
          </div>
        ) : (
          <div className="divide-y divide-line/80">{children}</div>
        )}
      </ErpSplitFormSection>
    );
  }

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
              disabled={disabled}
              onClick={onFillRemaining}
              className="px-2.5 py-1 text-[11px]"
            >
              Fill Remaining
            </ErpButton>
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={disabled}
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
  variant?: "card" | "sheet";
  children: ReactNode;
}

/**
 * Shared row shell for line-level quantity inspection with semantic over-limit alert styling.
 */
export function ErpInspectionRowShell({
  isOver = false,
  overWarning,
  variant = "card",
  children,
}: ErpInspectionRowShellProps) {
  if (variant === "sheet") {
    return (
      <div
        className={cn(
          "py-5 first:pt-0 last:pb-0 transition",
          isOver && "-mx-3 rounded-lg bg-danger-soft/60 px-3 py-4",
        )}
      >
        {children}
        {isOver && overWarning ? (
          <p className="mt-2 text-[11px] font-medium text-danger-ink">{overWarning}</p>
        ) : null}
      </div>
    );
  }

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
