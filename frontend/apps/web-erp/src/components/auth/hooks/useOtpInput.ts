"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export const OTP_SLOT_INDICES = [0, 1, 2, 3, 4, 5] as const;

/** Encapsulates 6-slot OTP/PIN input state mapping, focus navigation, backspace, and paste. */
export function useOtpInput(value: string, onChange: (next: string) => void) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = OTP_SLOT_INDICES.map((i) => value[i] ?? "");
  const firstEmptyIndex = digits.findIndex((item) => item === "");

  const focusSlot = (index: number) => {
    const target = inputRefs.current[Math.max(0, Math.min(5, index))];
    target?.focus();
    target?.select();
  };

  const setDigitAt = (index: number, char: string) => {
    const targetIndex = char && index > value.length ? value.length : index;
    const next = [...digits];
    next[targetIndex] = char;
    onChange(next.join(""));
    return targetIndex;
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigitAt(index, "");
      return;
    }

    if (clean.length > 1) {
      const startIndex = index > value.length ? value.length : index;
      const merged = [...digits];
      for (let offset = 0; offset < clean.length && startIndex + offset < 6; offset++) {
        merged[startIndex + offset] = clean[offset];
      }
      onChange(merged.join(""));
      focusSlot(Math.min(5, startIndex + clean.length));
      return;
    }

    const writtenIndex = setDigitAt(index, clean);
    if (writtenIndex < 5) {
      focusSlot(writtenIndex + 1);
    }
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      if (digits[index]) {
        setDigitAt(index, "");
      } else if (index > 0) {
        const prevIndex = Math.min(index - 1, Math.max(0, value.length - 1));
        setDigitAt(prevIndex, "");
        focusSlot(prevIndex);
      }
      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusSlot(index - 1);
      return;
    }

    if (event.key === "ArrowRight" && index < 5) {
      event.preventDefault();
      focusSlot(index + 1);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    focusSlot(Math.min(5, pasted.length));
  };

  return {
    inputRefs,
    digits,
    firstEmptyIndex,
    handleChange,
    handleKeyDown,
    handlePaste,
  };
}
