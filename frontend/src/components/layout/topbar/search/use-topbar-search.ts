"use client";

import * as React from "react";
import { TopbarSearchProps } from "./types";

export type UseTopbarSearchProps = Pick<
  TopbarSearchProps,
  "value" | "onChange" | "onSubmit" | "onOpenCommand"
>;

export function useTopbarSearch({
  value,
  onChange,
  onSubmit,
  onOpenCommand,
}: UseTopbarSearchProps = {}) {
  const [uncontrolledValue, setUncontrolledValue] = React.useState("");
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : uncontrolledValue;
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Global ⌘K / Ctrl+K listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (onOpenCommand) {
          onOpenCommand();
        } else {
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onOpenCommand]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = e.target.value;
    if (!isControlled) {
      setUncontrolledValue(newVal);
    }
    onChange?.(newVal);
  };

  const handleClear = () => {
    if (!isControlled) {
      setUncontrolledValue("");
    }
    onChange?.("");
    searchInputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      onSubmit?.();
    }
  };

  return {
    value: currentValue,
    searchInputRef,
    handleChange,
    handleClear,
    handleKeyDown,
  };
}
