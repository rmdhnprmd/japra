import { cn } from "@japra/ui";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

export type PosAlertTone = "danger" | "warning" | "positive" | "info";
export type PosAlertActionLayout = "auto" | "inline" | "stacked";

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
  actionLayout?: PosAlertActionLayout;
  className?: string;
}

export function PosAlert({
  tone = "info",
  title,
  children,
  action,
  actionLayout = "auto",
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

  const isStructured = Boolean(title || action);

  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn(
        "@container rounded-xl border px-4 text-xs",
        isStructured ? "py-3.5" : "py-3",
        ALERT_STYLES[tone],
        className,
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-3",
          actionLayout === "inline" && "flex-row flex-wrap items-center justify-between",
          actionLayout === "auto" && "@[30rem]:flex-row @[30rem]:items-center @[30rem]:justify-between",
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="min-w-0 space-y-1">
            {title ? (
              <p className="text-[13px] font-semibold leading-snug tracking-[-0.01em]">{title}</p>
            ) : null}
            <div className="leading-relaxed">{children}</div>
          </div>
        </div>
        {action ? (
          <div
            className={cn(
              "shrink-0",
              actionLayout === "stacked" && "pl-[26px]",
              actionLayout === "auto" && "pl-[26px] @[30rem]:pl-0",
            )}
          >
            {action}
          </div>
        ) : null}
      </div>
    </div>
  );
}
