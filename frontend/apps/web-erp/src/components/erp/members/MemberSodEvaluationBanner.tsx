import type { RoleEvaluationResultDto } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

interface MemberSodEvaluationBannerProps {
  evaluation: RoleEvaluationResultDto;
}

export function MemberSodEvaluationBanner({
  evaluation,
}: MemberSodEvaluationBannerProps) {
  return (
    <div
      className={`rounded-xl border p-3.5 text-xs ${
        evaluation.status === "BLOCKED"
          ? "border-danger-border bg-danger-soft text-danger-ink"
          : evaluation.status === "WARNING"
            ? "border-warning/40 bg-tint-peach text-[var(--tint-ink-peach)]"
            : "border-positive/35 bg-tint-mint text-[var(--tint-ink-mint)]"
      }`}
    >
      <p className="flex items-center gap-1.5 font-semibold">
        {evaluation.status === "BLOCKED" ? (
          <ShieldAlert className="size-4" aria-hidden />
        ) : evaluation.status === "WARNING" ? (
          <AlertTriangle className="size-4" aria-hidden />
        ) : (
          <CheckCircle2 className="size-4" aria-hidden />
        )}
        <span>
          3. SoD Evaluation ({evaluation.sod_profile}): {evaluation.status}
        </span>
      </p>
      {evaluation.conflicts.length > 0 ? (
        <ul className="mt-1.5 list-disc space-y-1 pl-5">
          {evaluation.conflicts.map((c, i) => (
            <li key={i}>{c.message}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1">Role combination passes all maker-checker checks.</p>
      )}
    </div>
  );
}
