import { CheckCircle2, TriangleAlert } from "lucide-react";
import type { DemoFormStatus } from "./useDemoRequestForm";

export function FormStatusBanner({ status }: { status: DemoFormStatus }) {
  return (
    <div aria-live="polite" className={status.kind !== "idle" ? "mt-4" : undefined}>
      {status.kind === "success" ? (
        <p className="flex items-start gap-2 rounded-sm border border-solid border-[var(--tint-ink-mint)]/30 bg-tint-mint p-3.5 font-mono text-xs leading-relaxed text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          We received your request and will email scheduling details shortly.
        </p>
      ) : null}
      {status.kind === "error" ? (
        <p className="flex items-start gap-2 rounded-sm border border-solid border-[var(--tint-ink-peach)]/30 bg-tint-peach p-3.5 font-mono text-xs leading-relaxed text-[var(--tint-ink-peach)]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {status.message}
        </p>
      ) : null}
    </div>
  );
}

