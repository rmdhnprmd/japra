"use client";

import { cn } from "@/lib/utils";
import { Spinner } from "./Spinner";

interface SubmitButtonProps {
  isPending: boolean;
  label: string;
  pendingLabel: string;
  className?: string;
}

export function SubmitButton({
  isPending,
  label,
  pendingLabel,
  className,
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={isPending}
      className={cn(
        "inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-[13.5px] font-semibold text-[var(--cta-ink)] shadow-[var(--shadow-cta)] transition-colors hover:bg-[var(--cta-hover)] disabled:opacity-60",
        className,
      )}
    >
      {isPending ? <Spinner className="size-4" /> : null}
      <span>{isPending ? pendingLabel : label}</span>
    </button>
  );
}

