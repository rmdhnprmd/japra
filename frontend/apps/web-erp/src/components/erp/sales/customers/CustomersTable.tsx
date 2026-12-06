"use client";

import type { CustomerDto } from "@japra/api-contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildCustomerRowActions } from "@/components/erp/sales/customers/buildCustomerRowActions";
import { CustomerLocationBadge } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatIdr } from "@/lib/workspace/formatters";

export type CustomerSortKey = "code" | "name" | "email" | "credit_limit";

export const CUSTOMER_SORT_DEFAULT_DIRS: Partial<Record<CustomerSortKey, ErpSortDir>> = {
  code: "asc",
  name: "asc",
  email: "asc",
  credit_limit: "desc",
};

interface CustomersTableProps {
  customers: CustomerDto[];
  canMutate: boolean;
  isFiltered?: boolean;
  submitting: boolean;
  onProposeLimit: (customer: CustomerDto) => void;
  onEditCustomer: (customer: CustomerDto) => void;
  onDeleteCustomer: (customer: CustomerDto) => void;
  sortKey?: CustomerSortKey | null;
  sortDir?: ErpSortDir;
  onToggleSort?: (column: CustomerSortKey) => void;
}

export function CustomersTable({
  customers,
  canMutate,
  isFiltered = false,
  submitting,
  onProposeLimit,
  onEditCustomer,
  onDeleteCustomer,
  sortKey = null,
  sortDir = "asc",
  onToggleSort,
}: CustomersTableProps) {
  const router = useRouter();

  const renderHeader = (
    label: string,
    column: CustomerSortKey,
    align: "left" | "right" = "left",
  ) =>
    onToggleSort ? (
      <ErpSortableTableHeader
        label={label}
        column={column}
        activeKey={sortKey}
        activeDir={sortDir}
        align={align}
        className="px-4"
        onToggle={onToggleSort}
      />
    ) : (
      <th className={align === "right" ? "px-4 py-3 text-right" : "px-4 py-3"}>{label}</th>
    );

  return (
    <ErpTableShell
      isEmpty={customers.length === 0}
      emptyMessage={
        isFiltered ? "No B2B customers match your search filter." : "No B2B customers found."
      }
      head={
        <tr>
          {renderHeader("Code", "code")}
          {renderHeader("Customer", "name")}
          {renderHeader("Email", "email")}
          {renderHeader("Credit Limit", "credit_limit", "right")}
          <th className="px-4 py-3 text-right">Available</th>
          <th className="px-4 py-3 text-right">Action</th>
        </tr>
      }
    >
      {customers.map((c) => {
        const detailHref = `/sales/customers/${c.id}`;
        const rowActions = buildCustomerRowActions({
          customer: c,
          canMutate,
          submitting,
          onOpenDetails: () => router.push(detailHref),
          onEditCustomer,
          onProposeLimit,
          onDeleteCustomer,
        });

        return (
          <tr key={c.id} className="hover:bg-surface-2/40">
            <td className="whitespace-nowrap px-4 py-3">
              <Link
                href={detailHref}
                className="font-mono text-xs font-semibold text-accent hover:underline"
              >
                {c.code}
              </Link>
            </td>
            <td className="px-4 py-3">
              <Link
                href={detailHref}
                className="group block max-w-full"
              >
                <ErpUserCell
                  src={c.avatar_data_url}
                  name={c.name}
                  nameBadge={
                    c.location_name?.trim() ? (
                      <CustomerLocationBadge locationName={c.location_name} />
                    ) : undefined
                  }
                  nameClassName="group-hover:underline"
                  subtitle={c.pic_name ? `PIC: ${c.pic_name}` : undefined}
                  subtitleClassName="truncate font-sans text-[11px]"
                  size="sm"
                />
              </Link>
            </td>
            <td className="px-4 py-3 text-xs text-muted">
              {c.contact_email ? (
                <span className="text-ink">{c.contact_email}</span>
              ) : (
                <span>—</span>
              )}
            </td>
            <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
              {formatIdr(c.credit_limit)}
              {c.credit_limit_change_status === "PENDING_APPROVAL" ? (
                <p className="text-[10px] font-medium text-warning-ink">
                  Pending: {formatIdr(c.pending_credit_limit ?? 0)}
                </p>
              ) : null}
            </td>
            <td className="px-4 py-3 text-right font-mono text-[var(--tint-ink-mint)]">
              {formatIdr(c.available_credit)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right">
              <ErpRowActionMenu
                ariaLabel={`Actions for customer ${c.name}`}
                menuLabel={`Actions for ${c.name}`}
                title="Customer actions"
                disabled={submitting}
                items={rowActions}
              />
            </td>
          </tr>
        );
      })}
    </ErpTableShell>
  );
}
