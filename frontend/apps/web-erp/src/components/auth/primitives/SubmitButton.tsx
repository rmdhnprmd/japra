"use client";

import type { ReactNode } from "react";
import { Spinner } from "@/components/shared/Spinner";
import { AuthButton } from "./AuthButton";

interface SubmitButtonProps {
  isPending: boolean;
  label: string;
  pendingLabel: string;
  rightIcon?: ReactNode;
  size?: "md" | "lg";
  className?: string;
}

export function SubmitButton({
  isPending,
  label,
  pendingLabel,
  rightIcon,
  size = "lg",
  className,
}: SubmitButtonProps) {
  const spinnerSize = size === "md" ? "size-3.5" : "size-4";

  return (
    <AuthButton
      type="submit"
      variant="primary"
      size={size}
      fullWidth={size === "lg"}
      disabled={isPending}
      className={className}
    >
      {isPending ? <Spinner className={spinnerSize} /> : null}
      <span>{isPending ? pendingLabel : label}</span>
      {!isPending ? rightIcon : null}
    </AuthButton>
  );
}
