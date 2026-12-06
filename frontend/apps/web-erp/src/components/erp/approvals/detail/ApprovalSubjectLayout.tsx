import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export type ApprovalDetailVariant = "card" | "sheet";

interface SubjectCardShellProps {
  icon: LucideIcon;
  title: ReactNode;
  headerRight?: ReactNode;
  variant?: ApprovalDetailVariant;
  children: ReactNode;
}

export function SubjectCardShell({
  icon: Icon,
  title,
  headerRight,
  variant = "card",
  children,
}: SubjectCardShellProps) {
  if (variant === "sheet") {
    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold tracking-tight text-ink">
            <Icon className="size-3.5 shrink-0 text-muted" aria-hidden />
            <span className="truncate">{title}</span>
          </div>
          {headerRight}
        </div>
        <div>{children}</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-bg/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
          <Icon className="size-3.5 text-accent" aria-hidden />
          <span>{title}</span>
        </div>
        {headerRight}
      </div>
      {children}
    </div>
  );
}

export interface SubjectLineTableRow {
  key: string;
  label: ReactNode;
  qtyLabel: ReactNode;
  unitPrice: number;
  lineTotal: number;
}

export function SubjectLinesTable({
  firstColumnLabel,
  rows,
  variant = "card",
}: {
  firstColumnLabel: string;
  rows: SubjectLineTableRow[];
  variant?: ApprovalDetailVariant;
}) {
  if (rows.length === 0) return null;
  const isSheet = variant === "sheet";
  return (
    <ErpTableShell
      className={cn("mt-3", isSheet ? "rounded-xl" : "mt-2.5 rounded-lg")}
      minWidthClassName={isSheet ? "text-xs" : "text-[11px]"}
      head={
        <tr className={cn("bg-surface-2", isSheet ? "text-[10.5px]" : "text-[10px]")}>
          <th className={isSheet ? "px-3 py-2" : "px-2.5 py-1.5"}>{firstColumnLabel}</th>
          <th className={cn("text-right", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>Qty</th>
          <th className={cn("text-right", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>Unit Price</th>
          <th className={cn("text-right", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>Total</th>
        </tr>
      }
    >
      {rows.map((row) => (
        <tr key={row.key}>
          <td className={cn("text-ink", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>{row.label}</td>
          <td
            className={cn(
              "text-right font-mono tabular-nums text-ink",
              isSheet ? "px-3 py-2" : "px-2.5 py-1.5",
            )}
          >
            {row.qtyLabel}
          </td>
          <td
            className={cn(
              "text-right font-mono tabular-nums text-muted",
              isSheet ? "px-3 py-2" : "px-2.5 py-1.5",
            )}
          >
            {formatIdr(row.unitPrice)}
          </td>
          <td
            className={cn(
              "text-right font-mono font-medium tabular-nums text-ink",
              isSheet ? "px-3 py-2" : "px-2.5 py-1.5",
            )}
          >
            {formatIdr(row.lineTotal)}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
