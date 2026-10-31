"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { TopbarBreadcrumbsProps, DEFAULT_BREADCRUMBS } from "./types";
import { TopbarBreadcrumbsHome } from "./topbar-breadcrumbs-home";
import { TopbarBreadcrumbsItem } from "./topbar-breadcrumbs-item";

export function TopbarBreadcrumbs({
  items,
  breadcrumbs,
  onHomeClick,
  className,
}: TopbarBreadcrumbsProps) {
  const activeItems = items ?? breadcrumbs ?? DEFAULT_BREADCRUMBS;

  return (
    <nav aria-label="Breadcrumb" className={cn("flex items-center gap-[6px] min-w-0", className)}>
      <TopbarBreadcrumbsHome onClick={onHomeClick} />

      <ol className="flex items-center gap-[6px] list-none p-0 m-0 min-w-0">
        {activeItems.map((crumb, idx) => {
          const isLast = idx === activeItems.length - 1;
          const isIntermediate = !isLast && activeItems.length > 1;

          return (
            <li
              key={`${crumb.label}-${idx}`}
              className={cn(
                "flex items-center gap-[6px] min-w-0",
                isIntermediate && "hidden sm:flex"
              )}
            >
              <ChevronRight
                aria-hidden="true"
                className="w-[12px] h-[12px] text-[#737373] dark:text-[#A3A3A3] shrink-0"
              />
              <TopbarBreadcrumbsItem
                item={crumb}
                isLast={isLast}
              />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

