import * as React from "react";
import { CheckCircle2, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertTone = "success" | "warning" | "destructive" | "info";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/**
 * Japra ERP Alert Component (CMP-002)
 *
 * Implements DS-000 Foundation Spec:
 * - 4 tones: success, warning, destructive, info
 * - 10px radius (--radius base), 1px solid structural border
 * - Semantic icon + 13px title + 12px description
 */
export function Alert({
  tone = "info",
  title,
  description,
  action,
  className,
  ...props
}: AlertProps) {
  const toneMap = {
    success: {
      border: "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20",
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
      titleColor: "text-emerald-950 dark:text-emerald-200",
      descColor: "text-emerald-800 dark:text-emerald-300",
    },
    warning: {
      border: "border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20",
      icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />,
      titleColor: "text-amber-950 dark:text-amber-200",
      descColor: "text-amber-800 dark:text-amber-300",
    },
    destructive: {
      border: "border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20",
      icon: <AlertCircle className="h-4 w-4 text-destructive shrink-0" />,
      titleColor: "text-red-950 dark:text-red-200",
      descColor: "text-red-800 dark:text-red-300",
    },
    info: {
      border: "border-border bg-card",
      icon: <Info className="h-4 w-4 text-muted-foreground shrink-0" />,
      titleColor: "text-foreground",
      descColor: "text-muted-foreground",
    },
  };

  const current = toneMap[tone];

  return (
    <div
      role="alert"
      className={cn(
        "rounded-[10px] border p-4 flex items-start gap-3 transition-colors",
        current.border,
        className
      )}
      {...props}
    >
      <div className="pt-0.5">{current.icon}</div>
      <div className="flex-1 space-y-0.5">
        <h5 className={cn("text-[13px] font-medium font-sans leading-none", current.titleColor)}>
          {title}
        </h5>
        {description && (
          <p className={cn("text-[12px] font-sans leading-relaxed pt-1", current.descColor)}>
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

