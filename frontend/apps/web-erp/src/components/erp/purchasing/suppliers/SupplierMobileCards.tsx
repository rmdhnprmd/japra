"use client";

import type { SupplierDto } from "@japra/api-contract";
import { FileText, Pencil, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";

export interface BuildSupplierRowActionsParams {
  supplier: SupplierDto;
  canMutate: boolean;
  submitting: boolean;
  onOpenDetails: () => void;
  onEdit: (supplier: SupplierDto) => void;
  onDelete: (supplier: SupplierDto) => void;
  onRestore: (supplier: SupplierDto) => void;
}

/** Builds row/card overflow actions for a supplier record. */
export function buildSupplierRowActions({
  supplier,
  canMutate,
  submitting,
  onOpenDetails,
  onEdit,
  onDelete,
  onRestore,
}: BuildSupplierRowActionsParams): ErpRowActionItem[] {
  const items: ErpRowActionItem[] = [
    { id: "details", label: "Open details", icon: FileText, onSelect: onOpenDetails },
  ];
  if (!canMutate) return items;
  if (supplier.deleted_at) {
    items.push({ id: "restore", label: "Restore supplier", icon: RotateCcw, disabled: submitting, onSelect: () => onRestore(supplier) });
    return items;
  }
  items.push(
    { id: "edit", label: "Edit supplier", icon: Pencil, disabled: submitting, onSelect: () => onEdit(supplier) },
    { id: "delete", label: "Delete supplier", icon: Trash2, tone: "danger", disabled: submitting, onSelect: () => onDelete(supplier) },
  );
  return items;
}

interface SupplierMobileCardsProps {
  suppliers: SupplierDto[];
  canMutate: boolean;
  submitting: boolean;
  onEdit: (supplier: SupplierDto) => void;
  onDelete: (supplier: SupplierDto) => void;
  onRestore: (supplier: SupplierDto) => void;
}

/** Responsive stacked card list for suppliers below the `lg` breakpoint. */
export function SupplierMobileCards({
  suppliers,
  canMutate,
  submitting,
  onEdit,
  onDelete,
  onRestore,
}: SupplierMobileCardsProps) {
  const router = useRouter();

  return (
    <div className="space-y-3 lg:hidden">
      {suppliers.map((supplier) => {
        const detailHref = `/purchasing/suppliers/${supplier.id}`;
        const email = supplier.contact_email?.trim() ?? "";
        const phone = supplier.phone_number?.trim() ?? "";
        const contactParts = [email, phone].filter(Boolean);
        const isPendingBank = supplier.bank_change_status === "PENDING_APPROVAL";
        const hasBadges = Boolean(supplier.deleted_at) || isPendingBank;
        const rowActions = buildSupplierRowActions({
          supplier,
          canMutate,
          submitting,
          onOpenDetails: () => router.push(detailHref),
          onEdit,
          onDelete,
          onRestore,
        });

        return (
          <ErpDocumentCard
            key={supplier.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {supplier.code}
              </Link>
            }
            badges={
              hasBadges ? (
                <>
                  {supplier.deleted_at ? <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge> : null}
                  {isPendingBank ? <ErpStatusBadge tone="warning">Bank change pending</ErpStatusBadge> : null}
                </>
              ) : undefined
            }
            subtitle={
              <Link href={detailHref} className="group block max-w-full">
                <ErpUserCell
                  src={supplier.avatar_data_url}
                  name={supplier.name}
                  nameClassName="transition-colors group-hover:text-accent group-hover:underline"
                  subtitle={supplier.pic_name ? `PIC: ${supplier.pic_name}` : undefined}
                  subtitleClassName="truncate font-sans text-[11px]"
                  size="sm"
                />
              </Link>
            }
            meta={contactParts.length > 0 ? <span className="break-words">{contactParts.join(" · ")}</span> : "No contact info"}
            totalAmount={`Net ${supplier.payment_terms_days}d`}
            summarySlot={
              supplier.bank_account_number ? (
                <span className="font-mono text-[11px] text-ink">
                  {supplier.bank_code ?? "BANK"} · {supplier.bank_account_number}
                </span>
              ) : (
                <span className="text-[11px] text-muted">No bank account</span>
              )
            }
            quickActions={rowActions}
            quickActionsAriaLabel={`Actions for supplier ${supplier.name}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
      <ErpAttachedPagination />
    </div>
  );
}
