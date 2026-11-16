import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type FieldProps = {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
};

export function Field({ id, label, error, children }: FieldProps) {
  return (
    <div>
      <label
        htmlFor={`demo-${id}`}
        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted"
      >
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={`demo-${id}-error`} className="mt-1.5 font-mono text-xs text-warning">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = {
  id: string;
  label: string;
  error?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({ id, label, error, className, ...props }: TextFieldProps) {
  return (
    <Field id={id} label={label} error={error}>
      <input
        id={`demo-${id}`}
        aria-invalid={!!error}
        aria-describedby={error ? `demo-${id}-error` : undefined}
        className={cn("field", error && "border-warning", className)}
        {...props}
      />
    </Field>
  );
}

type SelectFieldProps = {
  id: string;
  label: string;
  error?: string;
  options: readonly string[];
  placeholder?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">;

export function SelectField({
  id,
  label,
  error,
  options,
  placeholder = "Select…",
  className,
  ...props
}: SelectFieldProps) {
  return (
    <Field id={id} label={label} error={error}>
      <select
        id={`demo-${id}`}
        aria-invalid={!!error}
        aria-describedby={error ? `demo-${id}-error` : undefined}
        className={cn("field", error && "border-warning", className)}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </Field>
  );
}

