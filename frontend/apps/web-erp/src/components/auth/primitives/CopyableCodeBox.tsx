"use client";

import { Check, Copy } from "lucide-react";
import { useClipboardCopy } from "@/components/shared/useClipboardCopy";
import { cn } from "@/lib/utils";
import { AuthButton } from "./AuthButton";

interface CopyableCodeBoxProps {
  value: string;
  ariaLabel: string;
  resetDelayMs?: number;
  className?: string;
}

/** Monospace code/secret display box with a one-click clipboard copy button. */
export function CopyableCodeBox({
  value,
  ariaLabel,
  resetDelayMs = 1800,
  className,
}: CopyableCodeBoxProps) {
  const { copiedTarget, copyText } = useClipboardCopy<"code">({ resetDelayMs });
  const copied = copiedTarget === "code";

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5",
        className,
      )}
    >
      <span className="truncate font-mono text-[11.5px] font-semibold text-ink">{value}</span>
      <AuthButton
        variant="ghost"
        size="icon"
        onClick={() => void copyText(value, "code")}
        aria-label={ariaLabel}
        className="shrink-0"
      >
        {copied ? (
          <Check className="size-3.5 text-positive" aria-hidden />
        ) : (
          <Copy className="size-3.5" aria-hidden />
        )}
      </AuthButton>
    </div>
  );
}
