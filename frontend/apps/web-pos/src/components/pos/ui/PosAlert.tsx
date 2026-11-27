import { cn } from "@japra/ui";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

export type PosAlertTone = "danger" | "warning" | "positive" | "info";

const ALERT_STYLES: Record<PosAlertTone, string> = {
  danger: "border-danger-border bg-danger-soft text-danger-ink",
  warning: "border-[var(--warning-border)] bg-tint-peach text-[var(--tint-ink-peach)]",
  positive: "border-[var(--positive-border)] bg-tint-mint text-[var(--tint-ink-mint)]",
  info: "border-[var(--timezone-border)] bg-[var(--timezone-bg)] text-[var(--timezone-ink)]",
};

interface PosAlertProps {
  tone?: PosAlertTone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function PosAlert({
  tone = "info",
  title,
  children,
  action,
  className,
}: PosAlertProps) {
  const Icon =
    tone === "danger"
      ? XCircle
      : tone === "warning"
        ? AlertTriangle
        : tone === "positive"
          ? CheckCircle2
          : Info;

  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs",
        ALERT_STYLES[tone],
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 space-y-0.5">
          {title ? <p className="font-semibold">{title}</p> : null}
          <div className="leading-relaxed">{children}</div>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
