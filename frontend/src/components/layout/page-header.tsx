"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderProps } from "./page-header/types";
import { PageHeaderTitle } from "./page-header/page-header-title";
import { PageHeaderActions } from "./page-header/page-header-actions";
import { PageHeaderDateRange } from "./page-header/page-header-date-range";
import { PageHeaderActionButton } from "./page-header/page-header-action-button";

// Re-export all subcomponents and types
export * from "./page-header/index";

export function PageHeader({
  title = "Page Title",
  subtitle,
  description,
  dateRange,
  onDateRangeClick,
  primaryAction,
  secondaryAction,
  actions,
  children,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "w-full flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-[16px] transition-colors select-none",
        className
      )}
    >
      {/* Titles (Left) */}
      <PageHeaderTitle
        title={title}
        subtitle={subtitle}
        description={description}
      />

      {/* Actions (Right) */}
      <PageHeaderActions
        dateRange={dateRange}
        onDateRangeClick={onDateRangeClick}
        primaryAction={primaryAction}
        secondaryAction={secondaryAction}
        actions={actions}
      >
        {children}
      </PageHeaderActions>
    </div>
  );
}

// Compound component pattern attachment
PageHeader.Title = PageHeaderTitle;
PageHeader.Actions = PageHeaderActions;
PageHeader.DateRange = PageHeaderDateRange;
PageHeader.Action = PageHeaderActionButton;
