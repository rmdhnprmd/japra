"use client";

import { Check, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PasswordPolicyEvaluation } from "./passwordPolicy";

interface PasswordStrengthMeterProps {
  evaluation: PasswordPolicyEvaluation;
  showChecklist: boolean;
}

const BAR_INDICES = [1, 2, 3, 4] as const;

export function PasswordStrengthMeter({
  evaluation,
  showChecklist,
}: PasswordStrengthMeterProps) {
  const barTone =
    evaluation.score === 4
      ? "bg-positive"
      : evaluation.score === 3
        ? "bg-accent"
        : evaluation.score === 2
          ? "bg-warning"
          : "bg-danger";

  const rules = [
    { key: "length", label: "10+ characters", met: evaluation.minLength },
    { key: "case", label: "Uppercase and lowercase", met: evaluation.hasUpperAndLower },
    { key: "number", label: "One number (0-9)", met: evaluation.hasNumber },
    { key: "symbol", label: "One symbol (!@#$)", met: evaluation.hasSymbol },
  ] as const;

  if (!showChecklist) {
    return (
      <p className="text-[11.5px] leading-snug text-muted">
        Use 10+ characters with uppercase, lowercase, a number, and a symbol.
      </p>
    );
  }

  return (
    <div className="space-y-2 pt-0.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden>
        {BAR_INDICES.map((step) => (
          <span
            key={step}
            className={cn(
              "h-1 rounded-full transition-colors",
              evaluation.score >= step ? barTone : "bg-line",
            )}
          />
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {rules.map((rule) => (
          <li
            key={rule.key}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              rule.met ? "text-positive" : "text-muted",
            )}
          >
            {rule.met ? (
              <Check className="size-3 shrink-0" aria-hidden />
            ) : (
              <Circle className="size-3 shrink-0 opacity-60" aria-hidden />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

