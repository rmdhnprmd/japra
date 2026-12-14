"use client";

import type { BankReconciliationDto } from "@japra/api-contract";
import { BankReconciliationCard } from "@/components/erp/finance/cash-bank/BankReconciliationCard";
import { BankReconciliationTableRow } from "@/components/erp/finance/cash-bank/BankReconciliationTableRow";
import {
  DEFAULT_ERP_PAGE_SIZE,
  useErpClientPagination,
} from "@/components/erp/shared/hooks/useErpPagination";
import { ErpTablePagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";

const COLUMNS: ReadonlyArray<{ key: string; label: string; align?: "right" }> = [
  { key: "number", label: "Reconciliation" },
  { key: "date", label: "Statement date" },
  { key: "statement", label: "Statement balance", align: "right" },
  { key: "book", label: "Book balance", align: "right" },
  { key: "variance", label: "Variance", align: "right" },
  { key: "matching", label: "Matching" },
  { key: "status", label: "Status", align: "right" },
];

interface BankReconciliationListProps {
  reconciliations: BankReconciliationDto[];
}

/**
 * Responsive reconciliation register: paginated compact cards below `lg`, a ledger table with embedded pagination above.
 */
export function BankReconciliationList({ reconciliations }: BankReconciliationListProps) {
  const { pagedItems, paginationProps } = useErpClientPagination(reconciliations, {
    defaultPerPage: DEFAULT_ERP_PAGE_SIZE,
    itemLabel: "statements",
  });

  return (
    <>
      <div className="space-y-3 lg:hidden">
        {pagedItems.map((rec) => (
          <BankReconciliationCard key={rec.id} reconciliation={rec} />
        ))}
        {paginationProps && <ErpTablePagination {...paginationProps} />}
      </div>

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[860px] border-collapse"
        pagination={paginationProps ?? null}
        head={
          <tr>
            {COLUMNS.map((col, idx) => (
              <th
                key={col.key}
                scope="col"
                className={cn(
                  "whitespace-nowrap py-3",
                  col.align === "right" ? "text-right" : "text-left",
                  idx === 0 ? "pl-4 pr-3" : idx === COLUMNS.length - 1 ? "pl-3 pr-4" : "px-3",
                )}
              >
                {col.label}
              </th>
            ))}
          </tr>
        }
      >
        {pagedItems.map((rec) => (
          <BankReconciliationTableRow key={rec.id} reconciliation={rec} />
        ))}
      </ErpTableShell>
    </>
  );
}
