"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildCustomerRowActions } from "@/components/erp/sales/customers/buildCustomerRowActions";
import { CustomerMobileCards } from "@/components/erp/sales/customers/CustomerMobileCards";
import { CustomerLocationBadge } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";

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
  isDeletedView?: boolean;
  isFiltered?: boolean;
  submitting: boolean;
  onProposeLimit: (customer: CustomerDto) => void;
  onEditCustomer: (customer: CustomerDto) => void;
  onDeleteCustomer: (customer: CustomerDto) => void;
  onRestoreCustomer?: (customer: CustomerDto) => void;
  sortKey?: CustomerSortKey | null;
  sortDir?: ErpSortDir;
  onToggleSort?: (column: CustomerSortKey) => void;
}

export function CustomersTable({
  customers,
  canMutate,
  isDeletedView = false,
  isFiltered = false,
  submitting,
  onProposeLimit,
  onEditCustomer,
  onDeleteCustomer,
  onRestoreCustomer,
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

  const emptyMessage = isDeletedView
    ? isFiltered
      ? "No deleted customers match your search filter."
      : "No deleted customers."
    : isFiltered
      ? "No B2B customers match your search filter."
      : "No B2B customers found.";

  if (customers.length === 0) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  return (
    <div className="space-y-3">
      <CustomerMobileCards
        customers={customers}
        canMutate={canMutate}
        submitting={submitting}
        onProposeLimit={onProposeLimit}
        onEditCustomer={onEditCustomer}
        onDeleteCustomer={onDeleteCustomer}
        onRestoreCustomer={onRestoreCustomer}
      />
      <ErpTableShell
        className="hidden lg:block"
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
          onRestoreCustomer,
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
                    c.deleted_at || c.location_name?.trim() ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {c.deleted_at ? (
                          <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge>
                        ) : null}
                        {c.location_name?.trim() ? (
                          <CustomerLocationBadge locationName={c.location_name} />
                        ) : null}
                      </span>
                    ) : undefined
                  }
                  nameClassName="transition-colors group-hover:text-accent group-hover:underline"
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
    </div>
  );
}
