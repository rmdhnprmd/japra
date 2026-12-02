import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface SubjectCardShellProps {
  icon: LucideIcon;
  title: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function SubjectCardShell({
  icon: Icon,
  title,
  headerRight,
  children,
}: SubjectCardShellProps) {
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
}: {
  firstColumnLabel: string;
  rows: SubjectLineTableRow[];
}) {
  if (rows.length === 0) return null;
  return (
    <ErpTableShell
      className="mt-2.5 rounded-lg"
      minWidthClassName="text-[11px]"
      head={
        <tr className="bg-surface-2 text-[10px]">
          <th className="px-2.5 py-1.5">{firstColumnLabel}</th>
          <th className="px-2.5 py-1.5 text-right">Qty</th>
          <th className="px-2.5 py-1.5 text-right">Unit Price</th>
          <th className="px-2.5 py-1.5 text-right">Total</th>
        </tr>
      }
    >
      {rows.map((row) => (
        <tr key={row.key}>
          <td className="px-2.5 py-1.5 text-ink">{row.label}</td>
          <td className="px-2.5 py-1.5 text-right font-mono text-ink">{row.qtyLabel}</td>
          <td className="px-2.5 py-1.5 text-right font-mono text-muted">
            {formatIdr(row.unitPrice)}
          </td>
          <td className="px-2.5 py-1.5 text-right font-mono font-medium text-ink">
            {formatIdr(row.lineTotal)}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
