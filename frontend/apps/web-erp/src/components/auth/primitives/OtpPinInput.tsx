"use client";

import { cn } from "@/lib/utils";
import { OTP_SLOT_INDICES, useOtpInput } from "../hooks/useOtpInput";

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
  const { inputRefs, digits, firstEmptyIndex, handleChange, handleKeyDown, handlePaste } =
    useOtpInput(value, onChange);

  return (
    <div role="group" aria-label={ariaLabel} className="flex items-center gap-2">
      {OTP_SLOT_INDICES.map((index) => {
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
                "w-full rounded-lg border bg-surface text-center font-mono font-semibold text-ink tabular transition-[border-color,background-color,box-shadow] placeholder:text-muted/60 focus:border-accent focus:bg-accent-soft/40 focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:opacity-50",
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
