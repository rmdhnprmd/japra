"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";

interface ErpSearchInputProps extends Omit<ComponentPropsWithRef<"input">, "type"> {
  variant?: "underline" | "bare";
  containerClassName?: string;
  iconClassName?: string;
}

/** Shared search input supporting underline filters and borderless command bars. */
export function ErpSearchInput({
  variant = "underline",
  className,
  containerClassName,
  iconClassName,
  ref,
  ...props
}: ErpSearchInputProps) {
  const isUnderline = variant === "underline";

  return (
    <div
      className={cn(
        "group flex w-full items-center bg-transparent text-ink",
        isUnderline
          ? "inline-flex h-9 gap-2 border-b border-line-strong/70 px-1 text-[13px] transition hover:border-ink/60 focus-within:border-ink"
          : "gap-2.5 text-sm",
        containerClassName,
      )}
    >
      <ErpSolidIcon
        name="search"
        solid={false}
        className={cn(
          "shrink-0 text-muted",
          isUnderline
            ? "size-3.5 transition group-hover:text-ink group-focus-within:text-ink"
            : "size-4",
          iconClassName,
        )}
      />
      <input
        ref={ref}
        type="search"
        autoComplete="off"
        {...props}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-ink placeholder:text-muted focus:outline-none",
          isUnderline ? "text-[13px]" : "text-sm",
          className,
        )}
      />
    </div>
  );
}
