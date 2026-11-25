import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { BlueprintMarkers, type BlueprintNodeSpec } from "../primitives/BlueprintGrid";

type BaseFieldProps = {
  id: string;
  label: string;
  error?: string;
  cellClassName?: string;
  nodes?: readonly BlueprintNodeSpec[];
};

const BASE_CONTROL_CLASS =
  "w-full border-0 bg-transparent p-0 font-mono text-[0.9375rem] leading-snug focus:outline-none";

function getControlProps(id: string, error?: string) {
  return {
    id: `demo-${id}`,
    "aria-invalid": !!error,
    "aria-describedby": error ? `demo-${id}-error` : undefined,
  };
}

export function Field({
  id,
  label,
  error,
  cellClassName,
  nodes,
  children,
}: BaseFieldProps & { children: ReactNode }) {
  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between px-5 py-4 transition-colors duration-150 hover:bg-white/[0.02] focus-within:bg-[#d591fe]/[0.04] sm:px-6 sm:py-5",
        error && "shadow-[inset_0_-2px_0_0_var(--warning)]",
        cellClassName,
      )}
    >
      <BlueprintMarkers nodes={nodes} />
      <label
        htmlFor={`demo-${id}`}
        className={cn(
          "block cursor-text font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--nc-muted)] transition-colors group-focus-within:text-[var(--nc-accent)]",
          error && "text-warning",
        )}
      >
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {error ? (
        <p id={`demo-${id}-error`} className="mt-1.5 font-mono text-[11px] text-warning">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = BaseFieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({
  id,
  label,
  error,
  cellClassName,
  nodes,
  className,
  ...props
}: TextFieldProps) {
  return (
    <Field id={id} label={label} error={error} cellClassName={cellClassName} nodes={nodes}>
      <input
        {...getControlProps(id, error)}
        className={cn(
          BASE_CONTROL_CLASS,
          "text-[var(--nc-strong)] placeholder:text-[var(--nc-muted)]/60",
          className,
        )}
        {...props}
      />
    </Field>
  );
}

type SelectFieldProps = BaseFieldProps & {
  options: readonly string[];
  placeholder?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">;

export function SelectField({
  id,
  label,
  error,
  options,
  placeholder = "Select…",
  cellClassName,
  nodes,
  className,
  value,
  ...props
}: SelectFieldProps) {
  return (
    <Field id={id} label={label} error={error} cellClassName={cellClassName} nodes={nodes}>
      <div className="relative flex items-center">
        <select
          {...getControlProps(id, error)}
          value={value}
          className={cn(
            BASE_CONTROL_CLASS,
            "cursor-pointer appearance-none pr-6",
            !value ? "text-[var(--nc-muted)]/80" : "text-[var(--nc-strong)]",
            className,
          )}
          {...props}
        >
          <option value="" className="bg-[#121314] text-[#afb8c2]">
            {placeholder}
          </option>
          {options.map((option) => (
            <option key={option} className="bg-[#121314] text-[#f8fcfd]">
              {option}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-0 size-4 text-[var(--nc-muted)] transition-colors group-focus-within:text-[var(--nc-accent)]"
        />
      </div>
    </Field>
  );
}
