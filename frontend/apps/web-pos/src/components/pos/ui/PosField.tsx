"use client";

import { cn } from "@japra/ui";
import { Eye, EyeOff } from "lucide-react";
import {
  forwardRef,
  useId,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

interface BaseFieldWrapperProps {
  id?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  wrapperClassName?: string;
  labelRight?: ReactNode;
}

function FieldLabel({
  htmlFor,
  label,
  labelRight,
}: {
  htmlFor: string;
  label?: ReactNode;
  labelRight?: ReactNode;
}) {
  if (!label && !labelRight) return null;
  return (
    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink">
      {label ? <label htmlFor={htmlFor}>{label}</label> : <span />}
      {labelRight ? <span className="font-mono text-[11px] font-medium text-muted">{labelRight}</span> : null}
    </div>
  );
}

function FieldMessage({ hint, error }: { hint?: ReactNode; error?: ReactNode }) {
  if (error) return <p className="text-xs font-medium text-danger">{error}</p>;
  if (hint) return <p className="text-xs text-muted">{hint}</p>;
  return null;
}

export interface PosInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size">,
    BaseFieldWrapperProps {
  mono?: boolean;
  numericOnly?: boolean;
  showPasswordToggle?: boolean;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
}

export const PosInput = forwardRef<HTMLInputElement, PosInputProps>(function PosInput(
  {
    id,
    label,
    labelRight,
    hint,
    error,
    wrapperClassName,
    mono = false,
    numericOnly = false,
    showPasswordToggle = true,
    leftAddon,
    rightAddon,
    className,
    type,
    onChange,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPasswordWithToggle = type === "password" && showPasswordToggle;

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    if (numericOnly) {
      e.target.value = e.target.value.replace(/\D/g, "");
    }
    onChange?.(e);
  }

  return (
    <div className={cn("space-y-1.5", wrapperClassName)}>
      <FieldLabel htmlFor={inputId} label={label} labelRight={labelRight} />
      <div
        className={cn(
          "flex min-h-11 items-center gap-2 rounded-xl border bg-surface px-3.5 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent-soft",
          error ? "border-danger-border" : "border-line-strong",
          rest.disabled && "cursor-not-allowed bg-surface-2 opacity-60",
        )}
      >
        {leftAddon ? <span className="shrink-0 text-muted">{leftAddon}</span> : null}
        <input
          ref={ref}
          id={inputId}
          type={isPasswordWithToggle ? (passwordVisible ? "text" : "password") : type}
          inputMode={numericOnly ? "numeric" : rest.inputMode}
          onChange={handleChange}
          className={cn(
            "min-w-0 flex-1 bg-transparent py-2 text-sm text-ink placeholder:text-muted/75 focus:outline-none disabled:cursor-not-allowed",
            mono && "font-mono tabular-nums",
            className,
          )}
          {...rest}
        />
        {isPasswordWithToggle ? (
          <button
            type="button"
            disabled={rest.disabled}
            onClick={() => setPasswordVisible((prev) => !prev)}
            aria-label={passwordVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={passwordVisible}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            {passwordVisible ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </button>
        ) : null}
        {rightAddon ? <span className="shrink-0 text-muted">{rightAddon}</span> : null}
      </div>
      <FieldMessage hint={hint} error={error} />
    </div>
  );
});

export interface PosSelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size">,
    BaseFieldWrapperProps {
  mono?: boolean;
}

export const PosSelect = forwardRef<HTMLSelectElement, PosSelectProps>(function PosSelect(
  {
    id,
    label,
    labelRight,
    hint,
    error,
    wrapperClassName,
    mono = false,
    className,
    children,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className={cn("space-y-1.5", wrapperClassName)}>
      <FieldLabel htmlFor={selectId} label={label} labelRight={labelRight} />
      <select
        ref={ref}
        id={selectId}
        className={cn(
          "min-h-11 w-full rounded-xl border bg-surface px-3.5 py-2 text-sm text-ink transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent-soft disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60",
          error ? "border-danger-border" : "border-line-strong",
          mono && "font-mono tabular-nums",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <FieldMessage hint={hint} error={error} />
    </div>
  );
});
