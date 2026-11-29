"use client";

import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { ErpSolidIcon } from "./ErpSolidIcon";

interface ErpSearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  containerClassName?: string;
}

/** Minimalist bottom-bordered search filter matching the dashboard header search style. */
export function ErpSearchInput({
  className,
  containerClassName,
  ...props
}: ErpSearchInputProps) {
  return (
    <div
      className={cn(
        "group inline-flex h-9 w-full items-center gap-2 border-b border-line-strong/70 bg-transparent px-1 text-[13px] text-ink transition hover:border-ink/60 focus-within:border-ink",
        containerClassName,
      )}
    >
      <ErpSolidIcon
        name="search"
        solid={false}
        className="size-3.5 shrink-0 text-muted transition group-hover:text-ink group-focus-within:text-ink"
      />
      <input
        type="search"
        autoComplete="off"
        {...props}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none",
          className,
        )}
      />
    </div>
  );
}
