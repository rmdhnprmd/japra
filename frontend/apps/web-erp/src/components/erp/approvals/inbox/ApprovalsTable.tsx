"use client";

import type {
  ApprovalItemDto,
  ApprovalSortDir,
  ApprovalSortKey,
  ApprovalTabKey,
} from "@japra/api-contract";
import { ArrowDown, ArrowUp, ClipboardCheck, FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { ErpSelect, ErpToolbarPillButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ApprovalMobileCard } from "./ApprovalMobileCard";
import { ApprovalsTableRow } from "./ApprovalsTableRow";

interface ApprovalsTableProps {
  items: ApprovalItemDto[];
  activeTab: ApprovalTabKey;
  sortKey: ApprovalSortKey;
  sortDir: ApprovalSortDir;
  onToggleSort: (column: ApprovalSortKey) => void;
  loading: boolean;
  hasData: boolean;
  isFiltered?: boolean;
  showBulkSelect?: boolean;
  selectedIds: Record<string, boolean>;
  onToggleSelect: (id: string, checked: boolean) => void;
  onInspect: (item: ApprovalItemDto) => void;
}

export function ApprovalsTable({
  items,
  activeTab,
  sortKey,
  sortDir,
  onToggleSort,
  loading,
  hasData,
  isFiltered = false,
  showBulkSelect = true,
  selectedIds,
  onToggleSelect,
  onInspect,
}: ApprovalsTableProps) {
  const router = useRouter();
  const isHistoryTab = activeTab === "history";
  const isSubmissionsTab = activeTab === "my_submissions";

  if (loading || !hasData) {
    return (
      <ErpStatusBox
        message={showBulkSelect ? "Loading approval queue..." : "Loading your submissions..."}
      />
    );
  }

  if (items.length === 0) {
    const emptyMessage = isFiltered
      ? "No approvals match your filters."
      : isHistoryTab
        ? "No decision history yet."
        : isSubmissionsTab || !showBulkSelect
          ? "No submissions yet."
          : "No documents await review.";
    return <ErpStatusBox message={emptyMessage} />;
  }

  const buildRowActions = (item: ApprovalItemDto): ErpRowActionItem[] => [
    {
      id: "review",
      label: showBulkSelect ? "Review" : "Preview",
      icon: ClipboardCheck,
      onSelect: () => onInspect(item),
    },
    {
      id: "details",
      label: "Open details",
      icon: FileText,
      onSelect: () => router.push(`/approvals/${item.id}`),
    },
  ];

  const timelineSort: { label: string; column: ApprovalSortKey } = isHistoryTab
    ? { label: "Decided", column: "date" }
    : isSubmissionsTab
      ? { label: "SLA / Decided", column: "date" }
      : { label: "SLA", column: "sla" };

  const sortableColumns: ReadonlyArray<{
    label: string;
    column: ApprovalSortKey;
    align?: "left" | "right";
  }> = [
    { label: "Document", column: "document" },
    { label: "Party", column: "party" },
    { label: "Submitted By", column: "submitter" },
    { label: "Amount", column: "amount", align: "right" },
    { label: "Status", column: "status" },
    { label: timelineSort.label, column: timelineSort.column },
  ];

  const SortDirIcon = sortDir === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <span className="text-xs font-medium text-muted">Sort by</span>
        <div className="flex items-center gap-1.5">
          <ErpSelect
            id="approvals-mobile-sort"
            name="approvals-mobile-sort"
            aria-label="Sort approvals by"
            sizeVariant="compact"
            rounded="xl"
            noMargin
            value={sortKey}
            onChange={(e) => onToggleSort(e.target.value as ApprovalSortKey)}
            className="w-auto min-w-[8.5rem] rounded-full px-3"
          >
            {sortableColumns.map((col) => (
              <option key={col.column} value={col.column}>
                {col.label}
              </option>
            ))}
          </ErpSelect>
          <ErpToolbarPillButton
            onClick={() => onToggleSort(sortKey)}
            aria-label={sortDir === "asc" ? "Sort descending" : "Sort ascending"}
          >
            <SortDirIcon className="size-3.5 text-accent" aria-hidden />
            <span className="uppercase">{sortDir}</span>
          </ErpToolbarPillButton>
        </div>
      </div>

      <div className="space-y-3 lg:hidden">
        {items.map((item) => (
          <ApprovalMobileCard
            key={item.id}
            item={item}
            activeTab={activeTab}
            showBulkSelect={showBulkSelect}
            selected={Boolean(selectedIds[item.id])}
            onToggleSelect={(checked) => onToggleSelect(item.id, checked)}
            actions={buildRowActions(item)}
          />
        ))}
        <ErpAttachedPagination />
      </div>

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[960px] border-collapse"
        head={
          <tr className="tracking-wider">
            {showBulkSelect ? <th className="w-10 px-3 py-3 text-center">Bulk</th> : null}
            {sortableColumns.map((col) => (
              <ErpSortableTableHeader
                key={col.column}
                label={col.label}
                column={col.column}
                activeKey={sortKey}
                activeDir={sortDir}
                align={col.align}
                onToggle={onToggleSort}
              />
            ))}
            <th className="px-3 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {items.map((item) => (
          <ApprovalsTableRow
            key={item.id}
            item={item}
            activeTab={activeTab}
            showBulkSelect={showBulkSelect}
            selected={Boolean(selectedIds[item.id])}
            onToggleSelect={(checked) => onToggleSelect(item.id, checked)}
            actions={buildRowActions(item)}
          />
        ))}
      </ErpTableShell>
    </div>
  );
}
