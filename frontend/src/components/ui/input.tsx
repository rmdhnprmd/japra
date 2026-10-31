import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  sizeVariant?: "default" | "search";
}

/**
 * Japra ERP Input Component (CMP-002)
 *
 * Implements DS-000 shadcn Foundation v4.0 Nova style:
 * - Standard 32px height (36px for search / header actions)
 * - 8px radius (--radius-md), 1px solid var(--input)
 * - Error replaces border color with var(--destructive) (#E7000B)
 * - Focus state: 2px solid var(--ring) with 2px offset
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", error, sizeVariant = "default", ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        aria-invalid={error ? "true" : undefined}
        className={cn(
          "w-full rounded-[8px] border bg-background px-3 text-[13px] font-sans text-foreground placeholder:text-muted-foreground transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          sizeVariant === "default" ? "h-[32px]" : "h-[36px]",
          error
            ? "border-destructive focus-visible:ring-destructive/50"
            : "border-input hover:border-foreground/30",
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = "Input";

export interface FieldGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
  required?: boolean;
}

/**
 * Three-part anatomy wrapper: Label above, Control, Helper/Error text below (CMP-002)
 */
export function FieldGroup({
  label,
  helperText,
  errorText,
  required,
  className,
  children,
  ...props
}: FieldGroupProps) {
  return (
    <div className={cn("flex flex-col space-y-1.5", className)} {...props}>
      {label && (
        <label className="text-[13px] font-medium text-foreground flex items-center gap-1 font-sans">
          <span>{label}</span>
          {required && <span className="text-destructive">*</span>}
        </label>
      )}
      {children}
      {errorText ? (
        <p className="text-[12px] text-destructive font-sans">{errorText}</p>
      ) : helperText ? (
        <p className="text-[12px] text-muted-foreground font-sans">{helperText}</p>
      ) : null}
    </div>
  );
}

