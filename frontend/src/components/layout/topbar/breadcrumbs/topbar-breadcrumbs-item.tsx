"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { BreadcrumbItem } from "./types";

export interface TopbarBreadcrumbsItemProps {
  item: BreadcrumbItem;
  isLast: boolean;
}

const BASE_CLASS =
  "text-[13.5px]/[normal] md:text-[12.5px]/[normal] font-sans whitespace-nowrap truncate max-w-[90px] sm:max-w-[130px] md:max-w-[170px] lg:max-w-[220px]";

export function TopbarBreadcrumbsItem({
  item,
  isLast,
}: TopbarBreadcrumbsItemProps) {
  if (isLast) {
    return (
      <span
        aria-current="page"
        className={cn(
          BASE_CLASS,
          "font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] max-w-[110px] sm:max-w-[160px] md:max-w-[200px] lg:max-w-[260px]",
        )}
      >
        {item.label}
      </span>
    );
  }

  const interactiveClass = cn(
    BASE_CLASS,
    "font-normal text-[#737373] dark:text-[#A3A3A3] hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] transition-colors",
  );

  if (item.href) {
    return (
      <Link
        href={item.href}
        onClick={item.onClick}
        className={interactiveClass}
      >
        {item.label}
      </Link>
    );
  }

  if (item.onClick) {
    return (
      <button
        type="button"
        onClick={item.onClick}
        className={cn(interactiveClass, "cursor-pointer")}
      >
        {item.label}
      </button>
    );
  }

  return (
    <span
      className={cn(
        BASE_CLASS,
        "font-normal text-[#737373] dark:text-[#A3A3A3]",
      )}
    >
      {item.label}
    </span>
  );
}
