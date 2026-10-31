import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Japra ERP High Density Data Table Component (CMP-005 & Principle 8)
 *
 * Implements DS-000 Foundation Spec:
 * - 40px rows, single bottom border per row (zero vertical gridlines)
 * - 33.5px header in JetBrains Mono 10.5px uppercase, tracking: 0.8px, text-muted-foreground
 * - High readability, tabular-nums for numeric columns
 */
export function TableContainer({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-[14px] border border-border bg-card p-6 shadow-xs overflow-hidden",
        className
      )}
      {...props}
    />
  );
}

export function Table({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="relative w-full overflow-auto">
      <table
        className={cn("w-full caption-bottom text-left border-collapse", className)}
        {...props}
      />
    </div>
  );
}

export function TableHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        "border-b border-border text-[10.5px] font-mono uppercase tracking-[0.8px] text-muted-foreground",
        className
      )}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody
      className={cn("divide-y divide-border font-sans text-[12.5px]", className)}
      {...props}
    />
  );
}

export function TableRow({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "h-[40px] transition-colors hover:bg-muted/50 border-b border-border/80 last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "h-[33.5px] px-3 text-left align-middle font-normal font-mono text-[10.5px] text-muted-foreground tracking-[0.8px] select-none",
        className
      )}
      {...props}
    />
  );
}

export function TableCell({
  className,
  isMono = false,
  isNumeric = false,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement> & {
  isMono?: boolean;
  isNumeric?: boolean;
}) {
  return (
    <td
      className={cn(
        "px-3 align-middle text-[12.5px] text-foreground",
        isMono && "font-mono",
        isNumeric && "text-right tabular-nums font-mono",
        className
      )}
      {...props}
    />
  );
}

