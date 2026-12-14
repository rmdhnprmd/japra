"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { pluralize } from "@/components/erp/finance/periods-claims/periodsClaimsUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSearchInput } from "@/components/erp/shared/forms/ErpSearchInput";
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpSegmentedControl";
import {
  DEFAULT_ERP_PAGE_SIZE,
  useErpClientPagination,
} from "@/components/erp/shared/hooks/useErpPagination";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpTablePagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";

export interface RegisterTableColumn {
  key: string;
  label: string;
  align?: "right";
}

interface PeriodsClaimsRegisterShellProps<TItem, TStatus extends string> {
  headingId: string;
  title: string;
  description: string;
  itemLabelSingular: string;
  itemLabelPlural?: string;
  items: readonly TItem[];
  totalCount: number;
  defaultPerPage?: number;
  paginationDisabled?: boolean;
  searchConfig: {
    id: string;
    name: string;
    ariaLabel: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
  };
  statusConfig: {
    id: string;
    ariaLabel: string;
    options: ReadonlyArray<ErpSegmentedOption<TStatus>>;
    value: TStatus;
    onChange: (value: TStatus) => void;
  };
  isFiltered: boolean;
  onResetFilters: () => void;
  emptyState: {
    icon: LucideIcon;
    emptyTitle: string;
    emptyDescription: string;
    filteredTitle: string;
    filteredDescription: string;
    emptyActions?: ReactNode;
  };
  columns: ReadonlyArray<RegisterTableColumn>;
  hasActionColumn?: boolean;
  minWidthClassName?: string;
  headerActions?: ReactNode;
  renderMobileCard: (item: TItem) => ReactNode;
  renderTableRow: (item: TItem) => ReactNode;
}

/**
 * Shared responsive register section for Periods, Tax Amendments, and Shortage Claims:
 * unifies section header, search + segmented status toolbar, empty states, paginated mobile cards,
 * and sticky-header desktop table layout with embedded pagination.
 */
export function PeriodsClaimsRegisterShell<TItem, TStatus extends string>({
  headingId,
  title,
  description,
  itemLabelSingular,
  itemLabelPlural,
  items,
  totalCount,
  defaultPerPage = DEFAULT_ERP_PAGE_SIZE,
  paginationDisabled = false,
  searchConfig,
  statusConfig,
  isFiltered,
  onResetFilters,
  emptyState,
  columns,
  hasActionColumn = false,
  minWidthClassName = "min-w-[820px] border-collapse",
  headerActions,
  renderMobileCard,
  renderTableRow,
}: PeriodsClaimsRegisterShellProps<TItem, TStatus>) {
  const EmptyIcon = emptyState.icon;
  const filteredCount = items.length;
  const { pagedItems, paginationProps, resetPage } = useErpClientPagination(items, {
    defaultPerPage,
    itemLabel: itemLabelPlural ?? `${itemLabelSingular}s`,
    disabled: paginationDisabled,
  });

  return (
    <section className="space-y-4" aria-labelledby={headingId}>
      <ErpSectionHeader
        id={headingId}
        title={title}
        description={description}
        meta={
          isFiltered
            ? `${filteredCount} of ${pluralize(totalCount, itemLabelSingular, itemLabelPlural)}`
            : pluralize(totalCount, itemLabelSingular, itemLabelPlural)
        }
        actions={headerActions}
      />

      {totalCount > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <ErpSearchInput
            id={searchConfig.id}
            name={searchConfig.name}
            aria-label={searchConfig.ariaLabel}
            value={searchConfig.value}
            onChange={(e) => {
              resetPage();
              searchConfig.onChange(e.target.value);
            }}
            placeholder={searchConfig.placeholder}
            containerClassName="w-full sm:max-w-xs"
          />
          <ErpSegmentedControl<TStatus>
            id={statusConfig.id}
            ariaLabel={statusConfig.ariaLabel}
            size="sm"
            className="w-auto"
            options={statusConfig.options}
            value={statusConfig.value}
            onChange={(nextStatus) => {
              resetPage();
              statusConfig.onChange(nextStatus);
            }}
          />
        </div>
      ) : null}

      {filteredCount === 0 ? (
        <ErpEmptyState
          icon={EmptyIcon}
          title={isFiltered ? emptyState.filteredTitle : emptyState.emptyTitle}
          description={
            isFiltered ? emptyState.filteredDescription : emptyState.emptyDescription
          }
          actions={
            isFiltered ? (
              <ErpButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  resetPage();
                  onResetFilters();
                }}
              >
                Clear filters
              </ErpButton>
            ) : (
              emptyState.emptyActions
            )
          }
        />
      ) : (
        <>
          <div className="space-y-3 lg:hidden">
            {pagedItems.map((item) => renderMobileCard(item))}
            {paginationProps ? (
              <ErpTablePagination {...paginationProps} variant="standalone" />
            ) : null}
          </div>

          <ErpTableShell
            className="hidden lg:block"
            minWidthClassName={minWidthClassName}
            pagination={paginationProps ?? null}
            head={
              <tr>
                {columns.map((col, idx) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "whitespace-nowrap py-3",
                      col.align === "right" ? "text-right" : "text-left",
                      idx === 0
                        ? "pl-4 pr-3"
                        : idx === columns.length - 1
                          ? hasActionColumn
                            ? "w-12 pl-2 pr-4"
                            : "pl-3 pr-4"
                          : "px-3",
                    )}
                  >
                    {col.label || <span className="sr-only">Actions</span>}
                  </th>
                ))}
              </tr>
            }
          >
            {pagedItems.map((item) => renderTableRow(item))}
          </ErpTableShell>
        </>
      )}
    </section>
  );
}
