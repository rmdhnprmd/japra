"use client";

import type { SupplierDto } from "@japra/api-contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpRowActionMenu } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { buildSupplierRowActions, SupplierMobileCards } from "./SupplierMobileCards";

export type SupplierSortKey = "code" | "name" | "email" | "payment_terms_days";

export const SUPPLIER_SORT_DEFAULT_DIRS: Partial<Record<SupplierSortKey, ErpSortDir>> = {
  code: "asc",
  name: "asc",
  email: "asc",
  payment_terms_days: "desc",
};

interface SuppliersTableProps {
  suppliers: SupplierDto[];
  canMutate: boolean;
  isDeletedView?: boolean;
  isFiltered?: boolean;
  submitting?: boolean;
  onEdit: (supplier: SupplierDto) => void;
  onDelete: (supplier: SupplierDto) => void;
  onRestore: (supplier: SupplierDto) => void;
  sortKey?: SupplierSortKey | null;
  sortDir?: ErpSortDir;
  onToggleSort?: (column: SupplierSortKey) => void;
}

export function SuppliersTable({
  suppliers,
  canMutate,
  isDeletedView = false,
  isFiltered = false,
  submitting = false,
  onEdit,
  onDelete,
  onRestore,
  sortKey = null,
  sortDir = "asc",
  onToggleSort,
}: SuppliersTableProps) {
  const router = useRouter();

  const renderHeader = (
    label: string,
    column: SupplierSortKey,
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
      ? "No deleted suppliers match your search filter."
      : "No deleted suppliers."
    : isFiltered
      ? "No suppliers match your search filter."
      : "No suppliers registered yet.";

  if (suppliers.length === 0) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  return (
    <div className="space-y-3">
      <SupplierMobileCards
        suppliers={suppliers}
        canMutate={canMutate}
        submitting={submitting}
        onEdit={onEdit}
        onDelete={onDelete}
        onRestore={onRestore}
      />
      <ErpTableShell
        className="hidden lg:block"
        head={
          <tr>
            {renderHeader("Code", "code")}
            {renderHeader("Supplier", "name")}
            {renderHeader("Contact", "email")}
            <th className="px-4 py-3">Bank</th>
            {renderHeader("Terms", "payment_terms_days", "right")}
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        }
      >
        {suppliers.map((s) => {
          const detailHref = `/purchasing/suppliers/${s.id}`;
          const email = s.contact_email?.trim() ?? "";
          const phone = s.phone_number?.trim() ?? "";
          const rowActions = buildSupplierRowActions({
            supplier: s,
            canMutate,
            submitting,
            onOpenDetails: () => router.push(detailHref),
            onEdit,
            onDelete,
            onRestore,
          });

        return (
          <tr key={s.id} className="hover:bg-surface-2/40">
            <td className="whitespace-nowrap px-4 py-3">
              <Link
                href={detailHref}
                className="font-mono text-xs font-semibold text-accent hover:underline"
              >
                {s.code}
              </Link>
            </td>
            <td className="px-4 py-3">
              <Link href={detailHref} className="group block max-w-full">
                <ErpUserCell
                  src={s.avatar_data_url}
                  name={s.name}
                  nameBadge={
                    s.deleted_at ? (
                      <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge>
                    ) : undefined
                  }
                  nameClassName="transition-colors group-hover:text-accent group-hover:underline"
                  subtitle={s.pic_name ? `PIC: ${s.pic_name}` : undefined}
                  subtitleClassName="truncate font-sans text-[11px]"
                  size="sm"
                />
              </Link>
            </td>
            <td className="px-4 py-3 text-xs text-muted">
              {email || phone ? (
                <div>
                  {email ? <p className="text-ink">{email}</p> : null}
                  {phone ? (
                    <p
                      className={
                        email ? "mt-0.5 font-mono text-[11px] text-muted" : "font-mono text-ink"
                      }
                    >
                      {phone}
                    </p>
                  ) : null}
                </div>
              ) : (
                <span>—</span>
              )}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-xs">
              {s.bank_account_number ? (
                <span className="font-mono text-ink">
                  {s.bank_code ?? "BANK"} · {s.bank_account_number}
                </span>
              ) : (
                <span className="text-muted">—</span>
              )}
              {s.bank_change_status === "PENDING_APPROVAL" ? (
                <p className="text-[10px] font-medium text-warning-ink">
                  Bank change pending
                </p>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
              Net {s.payment_terms_days}d
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right">
              <ErpRowActionMenu
                ariaLabel={`Actions for supplier ${s.name}`}
                menuLabel={`Actions for ${s.name}`}
                title="Supplier actions"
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
