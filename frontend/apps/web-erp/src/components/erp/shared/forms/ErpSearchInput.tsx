"use client";

import { X } from "lucide-react";
import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { ErpSolidIcon } from "../ui/ErpSolidIcon";

interface ErpSearchInputProps extends Omit<ComponentPropsWithRef<"input">, "type"> {
  variant?: "underline" | "bare";
  containerClassName?: string;
  iconClassName?: string;
  onClear?: () => void;
  clearAriaLabel?: string;
}

/** Shared search input supporting underline filters and borderless command bars. */
export function ErpSearchInput({
  variant = "underline",
  className,
  containerClassName,
  iconClassName,
  onClear,
  clearAriaLabel = "Clear search",
  ref,
  ...props
}: ErpSearchInputProps) {
  const isUnderline = variant === "underline";
  const hasValue = typeof props.value === "string" && props.value.length > 0;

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
      {onClear && hasValue ? (
        <button
          type="button"
          aria-label={clearAriaLabel}
          onClick={onClear}
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted transition hover:text-ink"
        >
          <X className="size-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
