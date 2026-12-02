"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpStatusBox } from "./ErpStatusBox";

interface ErpTableShellProps {
  isEmpty?: boolean;
  emptyMessage?: string;
  minWidthClassName?: string;
  className?: string;
  head?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * Standardized scrollable ERP data table container with consistent header typography and empty state.
 */
export function ErpTableShell({
  isEmpty = false,
  emptyMessage = "No records found.",
  minWidthClassName,
  className,
  head,
  bodyClassName = "divide-y divide-line",
  children,
}: ErpTableShellProps) {
  if (isEmpty) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-line bg-surface", className)}>
      <table className={cn("w-full text-left text-xs", minWidthClassName)}>
        {head ? (
          <thead className="erp-hero-surface border-b border-line font-mono text-[10.5px] uppercase text-muted">
            {head}
          </thead>
        ) : null}
        <tbody className={bodyClassName}>{children}</tbody>
      </table>
    </div>
  );
}

interface ErpTableEmptyRowProps {
  colSpan: number;
  message: string;
}

/**
 * Centered table row placeholder for tables that preserve column headers during loading or empty states.
 */
export function ErpTableEmptyRow({ colSpan, message }: ErpTableEmptyRowProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-6 text-center text-muted">
        {message}
      </td>
    </tr>
  );
}
