"use client";

import type { ApBillDto } from "@japra/api-contract";
import { ApBillCard } from "@/components/erp/finance/ap/ApBillCard";
import { ApBillsTableRow } from "@/components/erp/finance/ap/ApBillsTableRow";
import type { ApBillSortKey } from "@/components/erp/finance/ap/apBillsUtils";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import {
  ErpMobileSortBar,
  type ErpMobileSortOption,
} from "@/components/erp/shared/ui/ErpMobileSortBar";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";

const AP_TABLE_COLUMNS: ReadonlyArray<{
  column: ApBillSortKey;
  label: string;
  align?: "left" | "right";
}> = [
  { column: "bill_number", label: "Bill" },
  { column: "supplier", label: "Supplier" },
  { column: "match", label: "3-Way Match" },
  { column: "due_date", label: "Due Date" },
  { column: "amount", label: "Amount", align: "right" },
  { column: "status", label: "Status" },
];

const AP_MOBILE_SORT_OPTIONS: ReadonlyArray<ErpMobileSortOption<ApBillSortKey>> =
  AP_TABLE_COLUMNS.map(({ column, label }) => ({ column, label }));

interface ApBillsListProps {
  bills: ApBillDto[];
  isFiltered?: boolean;
  currentUserId: string | undefined;
  canVerify: boolean;
  canEscalateVerify: boolean;
  canRequestSettlement: boolean;
  submitting: boolean;
  sort?: {
    sortKey: ApBillSortKey | null;
    sortDir: ErpSortDir;
    onToggleSort: (column: ApBillSortKey) => void;
  };
  onVerify: (billId: string) => Promise<void>;
  onEscalateVerify: (billId: string) => Promise<void>;
  onRequestEmergencySettlement: (bill: ApBillDto) => Promise<void>;
}

/**
 * Responsive AP bills view: renders compact cards on mobile/tablet and
 * a clean, sortable financial ledger table (`ErpTableShell`) on desktop.
 */
export function ApBillsList({
  bills,
  isFiltered = false,
  currentUserId,
  canVerify,
  canEscalateVerify,
  canRequestSettlement,
  submitting,
  sort,
  onVerify,
  onEscalateVerify,
  onRequestEmergencySettlement,
}: ApBillsListProps) {
  if (bills.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Supplier Bills match the current status or search filter."
            : "No Supplier Bills found in scope."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {sort ? (
        <ErpMobileSortBar
          options={AP_MOBILE_SORT_OPTIONS}
          sortKey={sort.sortKey}
          sortDir={sort.sortDir}
          onToggleSort={sort.onToggleSort}
          ariaLabel="Sort AP bills by"
        />
      ) : null}

      <div className="space-y-3 lg:hidden">
        {bills.map((bill) => (
          <ApBillCard
            key={bill.id}
            bill={bill}
            isSelfMaker={bill.created_by === currentUserId}
            canVerify={canVerify}
            canEscalateVerify={canEscalateVerify}
            canRequestSettlement={canRequestSettlement}
            submitting={submitting}
            onVerify={onVerify}
            onEscalateVerify={onEscalateVerify}
            onRequestEmergencySettlement={onRequestEmergencySettlement}
          />
        ))}
        <ErpAttachedPagination />
      </div>

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[700px] border-collapse"
        head={
          <tr className="tracking-wider">
            {AP_TABLE_COLUMNS.map((col, idx) =>
              sort ? (
                <ErpSortableTableHeader
                  key={col.column}
                  label={col.label}
                  column={col.column}
                  activeKey={sort.sortKey}
                  activeDir={sort.sortDir}
                  align={col.align}
                  onToggle={sort.onToggleSort}
                  className={
                    idx === 0
                      ? "py-3 pl-3.5 pr-2 2xl:px-4"
                      : "px-2 py-3 2xl:px-4"
                  }
                />
              ) : (
                <th
                  key={col.column}
                  className={
                    col.align === "right"
                      ? "whitespace-nowrap px-2 py-3 text-right 2xl:px-4"
                      : idx === 0
                        ? "whitespace-nowrap py-3 pl-3.5 pr-2 2xl:px-4"
                        : "whitespace-nowrap px-2 py-3 2xl:px-4"
                  }
                >
                  {col.label}
                </th>
              ),
            )}
            <th className="whitespace-nowrap py-3 pl-2 pr-3.5 text-right 2xl:px-4">Actions</th>
          </tr>
        }
      >
        {bills.map((bill) => (
          <ApBillsTableRow
            key={bill.id}
            bill={bill}
            isSelfMaker={bill.created_by === currentUserId}
            canVerify={canVerify}
            canEscalateVerify={canEscalateVerify}
            canRequestSettlement={canRequestSettlement}
            submitting={submitting}
            onVerify={onVerify}
            onEscalateVerify={onEscalateVerify}
            onRequestEmergencySettlement={onRequestEmergencySettlement}
          />
        ))}
      </ErpTableShell>
    </div>
  );
}
