import { CheckCircle2, TriangleAlert } from "lucide-react";
import type { DemoFormStatus } from "./useDemoRequestForm";

export function FormStatusBanner({ status }: { status: DemoFormStatus }) {
  return (
    <div aria-live="polite" className="sm:col-span-2">
      {status.kind === "success" ? (
        <p className="flex items-start gap-2 rounded-xl bg-tint-mint p-4 text-sm text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          We received your request and will email scheduling details shortly.
        </p>
      ) : null}
      {status.kind === "error" ? (
        <p className="flex items-start gap-2 rounded-xl bg-tint-peach p-4 text-sm text-[var(--tint-ink-peach)]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {status.message}
        </p>
      ) : null}
    </div>
  );
}

