"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderActionsProps } from "./types";
import { PageHeaderDateRange } from "./page-header-date-range";
import { PageHeaderActionButton } from "./page-header-action-button";

export function PageHeaderActions({
  dateRange,
  onDateRangeClick,
  primaryAction,
  secondaryAction,
  actions,
  children,
  className,
}: PageHeaderActionsProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 md:gap-[8px] shrink-0 w-full sm:w-auto",
        className
      )}
    >
      {/* Date Range Selector Pill */}
      {dateRange && (
        <PageHeaderDateRange
          dateRange={dateRange}
          onClick={onDateRangeClick}
        />
      )}

      {/* Secondary Action */}
      {secondaryAction && (
        <PageHeaderActionButton
          {...secondaryAction}
          variant={secondaryAction.variant ?? "secondary"}
        />
      )}

      {/* Primary Action */}
      {primaryAction && (
        <PageHeaderActionButton
          {...primaryAction}
          variant={primaryAction.variant ?? "primary"}
        />
      )}

      {/* Custom Actions slot */}
      {actions}

      {/* Children slot */}
      {children}
    </div>
  );
}

