"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

interface OtpPinInputProps {
  idPrefix: string;
  ariaLabel: string;
  value: string;
  onChange: (next: string) => void;
  splitDash?: boolean;
  masked?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

const SLOT_INDICES = [0, 1, 2, 3, 4, 5] as const;

export function OtpPinInput({
  idPrefix,
  ariaLabel,
  value,
  onChange,
  splitDash = false,
  masked = false,
  disabled = false,
  compact = false,
}: OtpPinInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = SLOT_INDICES.map((i) => value[i] ?? "");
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

  return (
    <div role="group" aria-label={ariaLabel} className="flex items-center gap-2">
      {SLOT_INDICES.map((index) => {
        const current = digits[index];
        const isFirstEmpty = index === firstEmptyIndex;

        return (
          <div key={index} className="contents">
            {splitDash && index === 3 ? (
              <span className="px-0.5 font-mono text-lg text-muted select-none" aria-hidden>
                –
              </span>
            ) : null}
            <input
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              id={`${idPrefix}-${index}`}
              type={masked ? "password" : "text"}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={6}
              disabled={disabled}
              aria-label={`${ariaLabel} digit ${index + 1}`}
              placeholder={masked ? "–" : "•"}
              value={current}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
              className={cn(
                "w-full rounded-lg border bg-surface text-center font-mono font-semibold text-ink tabular transition-colors placeholder:text-muted/60 focus:border-accent focus:bg-accent-soft/40 focus:outline-none disabled:opacity-50",
                compact ? "h-11 text-[16px]" : "h-12 text-[19px]",
                isFirstEmpty ? "border-accent/60 bg-accent-soft/20" : "border-line-strong",
              )}
            />
          </div>
        );
      })}
    </div>
  );
}

