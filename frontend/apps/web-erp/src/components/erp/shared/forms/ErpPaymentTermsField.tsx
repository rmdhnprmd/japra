"use client";

import { ErpFormField } from "@/components/erp/shared/forms/ErpFormField";
import { ErpAffixedInput } from "@/components/erp/shared/forms/ErpFormInputs";
import { cn } from "@/lib/utils";

export interface ErpPaymentTermPreset {
  label: string;
  days: number;
}

export const DEFAULT_PAYMENT_TERM_PRESETS: ReadonlyArray<ErpPaymentTermPreset> = [
  { label: "COD", days: 0 },
  { label: "NET 14", days: 14 },
  { label: "NET 30", days: 30 },
  { label: "NET 60", days: 60 },
];

export interface ErpPaymentTermsFieldProps {
  id: string;
  name?: string;
  label?: string;
  hint?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  required?: boolean;
  presets?: ReadonlyArray<ErpPaymentTermPreset>;
  className?: string;
}

/**
 * Reusable payment terms input with segmented quick-presets (COD / NET 14 / NET 30 / NET 60)
 * synced with a numeric `days` affixed input. Suitable for Customer & Supplier master forms.
 */
export function ErpPaymentTermsField({
  id,
  name = "payment_terms_days",
  label = "Payment Terms",
  hint = "0 days for COD/Cash, up to 365 days (defaults to NET 30).",
  value,
  onChange,
  disabled = false,
  required = false,
  presets = DEFAULT_PAYMENT_TERM_PRESETS,
  className,
}: ErpPaymentTermsFieldProps) {
  const parsed = Number(value);
  const activeDays =
    value.trim() !== "" && Number.isFinite(parsed) && parsed >= 0
      ? Math.trunc(parsed)
      : null;

  return (
    <ErpFormField
      htmlFor={id}
      label={label}
      required={required}
      hint={hint}
      className={className}
    >
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Payment terms quick presets"
          className="inline-flex h-10 items-center rounded-lg border border-line bg-bg/70 p-1"
        >
          {presets.map((preset) => {
            const isActive = activeDays === preset.days;
            return (
              <button
                key={preset.label}
                type="button"
                disabled={disabled}
                aria-pressed={isActive}
                onClick={() => onChange(String(preset.days))}
                className={cn(
                  "h-full cursor-pointer rounded-md px-2.5 text-[11.5px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
                  isActive
                    ? "bg-surface text-ink shadow-2xs ring-1 ring-line"
                    : "text-muted hover:text-ink",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <ErpAffixedInput
          id={id}
          name={name}
          type="number"
          min="0"
          max="365"
          required={required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          suffix="days"
          containerClassName="h-10 w-[104px] shrink-0 bg-surface border-line-strong/80 shadow-2xs"
          inputClassName="text-[13px]"
        />
      </div>
    </ErpFormField>
  );
}
