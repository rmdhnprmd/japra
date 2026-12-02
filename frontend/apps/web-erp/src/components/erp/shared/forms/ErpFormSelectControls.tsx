"use client";

import type { SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import {
  erpControlClasses,
  type FieldRadius,
  type FieldSize,
} from "./ErpFormField";

interface ErpSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  sizeVariant?: FieldSize;
  mono?: boolean;
  rounded?: FieldRadius;
  noMargin?: boolean;
}

export function ErpSelect({
  sizeVariant = "default",
  mono = false,
  rounded = "lg",
  noMargin = false,
  className,
  children,
  ...props
}: ErpSelectProps) {
  return (
    <select
      {...props}
      className={erpControlClasses({ sizeVariant, mono, rounded, noMargin, className })}
    >
      {children}
    </select>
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
