import type { RoleEvaluationResultDto } from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface MemberSodEvaluationBannerProps {
  evaluation: RoleEvaluationResultDto;
}

export function MemberSodEvaluationBanner({
  evaluation,
}: MemberSodEvaluationBannerProps) {
  const tone =
    evaluation.status === "BLOCKED"
      ? "danger"
      : evaluation.status === "WARNING"
        ? "warning"
        : "success";

  return (
    <ErpCallout tone={tone} className="p-3.5">
      <p className="flex items-center gap-1.5 font-semibold">
        {evaluation.status === "BLOCKED" ? (
          <ShieldAlert className="size-4" aria-hidden />
        ) : evaluation.status === "WARNING" ? (
          <AlertTriangle className="size-4" aria-hidden />
        ) : (
          <CheckCircle2 className="size-4" aria-hidden />
        )}
        <span>
          3. SoD Evaluation ({formatEnumLabel(evaluation.sod_profile)}): {formatEnumLabel(evaluation.status)}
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
    </ErpCallout>
  );
}
