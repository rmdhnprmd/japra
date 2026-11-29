"use client";

import { cn } from "@/lib/utils";

interface FormValidationErrorProps {
  message: string | null | undefined;
  className?: string;
}

export function FormValidationError({ message, className }: FormValidationErrorProps) {
  if (!message) return null;

  return (
    <p role="alert" className={cn("text-[12px] font-medium text-danger", className)}>
      {message}
    </p>
  );
}
