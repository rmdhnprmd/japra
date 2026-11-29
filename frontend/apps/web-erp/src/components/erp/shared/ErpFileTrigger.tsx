"use client";

import { Upload } from "lucide-react";
import { useId, type ChangeEvent, type ReactNode, type Ref } from "react";
import { cn } from "@/lib/utils";

export interface ErpFileTriggerProps {
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  label: ReactNode;
  icon?: ReactNode;
  accept?: string;
  disabled?: boolean;
  size?: "compact" | "md";
  tone?: "bg" | "surface";
  onFileSelect: (file: File) => void | Promise<void>;
  className?: string;
}

/**
 * Accessible hidden file input paired with a styled trigger label for single-file uploads.
 */
export function ErpFileTrigger({
  id,
  inputRef,
  label,
  icon,
  accept,
  disabled = false,
  size = "md",
  tone = "bg",
  onFileSelect,
  className,
}: ErpFileTriggerProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void onFileSelect(file);
  }

  return (
    <>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={handleChange}
        className="sr-only"
      />
      <label
        htmlFor={inputId}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong font-medium text-ink transition hover:border-accent",
          tone === "surface" ? "bg-surface" : "bg-bg",
          size === "compact"
            ? "px-2.5 py-1 text-[11px]"
            : "min-h-8 px-3 text-[11.5px]",
          disabled && "pointer-events-none opacity-50",
          className,
        )}
      >
        {icon ?? <Upload className="size-3.5 text-muted" aria-hidden />}
        <span>{label}</span>
      </label>
    </>
  );
}
