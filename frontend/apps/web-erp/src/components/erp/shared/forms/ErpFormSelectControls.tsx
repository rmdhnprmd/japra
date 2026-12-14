"use client";

import { ChevronDown } from "lucide-react";
import type { SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import {
  erpControlClasses,
  type FieldRadius,
  type FieldSize,
} from "./ErpFormField";

const SELECT_OUTER_TOKEN_RE =
  /^(?:(?:sm|md|lg|xl|2xl):)?(?:mt-|mb-|my-|m-|w-|min-w-|max-w-|flex-|grow|shrink|self-|col-span-|row-span-)/;
const SELECT_MARGIN_TOP_RE = /^(?:(?:sm|md|lg|xl|2xl):)?(?:mt-|my-|m-)/;
const SELECT_WIDTH_RE = /^(?:(?:sm|md|lg|xl|2xl):)?w-/;

function splitSelectLayoutClasses(className?: string) {
  if (!className) {
    return { outerClasses: [], innerClassName: undefined, hasMarginTop: false, hasWidth: false };
  }
  const outerClasses: string[] = [];
  const innerClasses: string[] = [];
  let hasMarginTop = false;
  let hasWidth = false;

  for (const token of className.trim().split(/\s+/)) {
    if (!token) continue;
    if (SELECT_OUTER_TOKEN_RE.test(token)) {
      outerClasses.push(token);
      if (SELECT_MARGIN_TOP_RE.test(token)) hasMarginTop = true;
      if (SELECT_WIDTH_RE.test(token)) hasWidth = true;
    } else {
      innerClasses.push(token);
    }
  }

  return {
    outerClasses,
    innerClassName: innerClasses.length > 0 ? innerClasses.join(" ") : undefined,
    hasMarginTop,
    hasWidth,
  };
}

interface ErpSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  sizeVariant?: FieldSize;
  mono?: boolean;
  rounded?: FieldRadius;
  noMargin?: boolean;
  containerClassName?: string;
}

export function ErpSelect({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  noMargin = false,
  containerClassName,
  className,
  children,
  ...props
}: ErpSelectProps) {
  if (className?.includes("appearance-none")) {
    return (
      <select
        {...props}
        className={erpControlClasses({ sizeVariant, mono, rounded, noMargin, className })}
      >
        {children}
      </select>
    );
  }

  const { outerClasses, innerClassName, hasMarginTop, hasWidth } =
    splitSelectLayoutClasses(className);

  return (
    <div
      className={cn(
        "relative",
        !hasWidth && "w-full",
        !noMargin && !hasMarginTop && "mt-1",
        outerClasses,
        containerClassName,
      )}
    >
      <select
        {...props}
        className={cn(
          erpControlClasses({
            sizeVariant,
            mono,
            rounded,
            noMargin: true,
            className: innerClassName,
          }),
          "appearance-none",
          sizeVariant === "compact" ? "pr-8" : "pr-9",
        )}
      >
        {children}
      </select>
      <ChevronDown
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted",
          sizeVariant === "compact" ? "right-2.5 size-3.5" : "right-3 size-4",
          props.disabled && "opacity-50",
        )}
        aria-hidden
      />
    </div>
  );
}

interface ErpTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  sizeVariant?: FieldSize;
  rounded?: FieldRadius;
  noMargin?: boolean;
}

export function ErpTextarea({
  sizeVariant = "default",
  rounded = "lg",
  noMargin = false,
  className,
  ...props
}: ErpTextareaProps) {
  return (
    <textarea
      {...props}
      className={erpControlClasses({ sizeVariant, rounded, noMargin, className })}
    />
  );
}
