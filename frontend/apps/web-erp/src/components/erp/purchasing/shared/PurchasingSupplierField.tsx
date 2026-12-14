"use client";

import type { SupplierDto } from "@japra/api-contract";
import Link from "next/link";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";

interface PurchasingSupplierFieldProps {
  idPrefix: string;
  suppliers: SupplierDto[];
  supplierId: string;
  selectedSupplier: SupplierDto | null;
  archivedSupplier?: {
    id: string;
    code?: string | null;
    name?: string | null;
  } | null;
  showManageLink?: boolean;
  onSupplierChange: (supplierId: string) => void;
  disabled?: boolean;
  variant?: "card" | "sheet";
}

/**
 * Shared vendor selector and terms/contact preview used in Purchasing document creation and edit forms.
 */
export function PurchasingSupplierField({
  idPrefix,
  suppliers,
  supplierId,
  selectedSupplier,
  archivedSupplier,
  showManageLink = true,
  onSupplierChange,
  disabled = false,
  variant = "sheet",
}: PurchasingSupplierFieldProps) {
  const isSheet = variant === "sheet";
  const hasArchivedFallback = Boolean(
    archivedSupplier?.id && !suppliers.some((s) => s.id === archivedSupplier.id),
  );

  return (
    <>
      <ErpFormField
        htmlFor={`${idPrefix}-supplier`}
        label="Supplier"
        required
        className="sm:col-span-2"
        labelAction={
          showManageLink ? (
            <Link
              href="/purchasing/suppliers"
              className="text-[11px] font-medium text-accent hover:underline"
            >
              Manage Vendors →
            </Link>
          ) : undefined
        }
        hint={
          suppliers.length === 0 ? (
            <span className="text-warning-ink">
              No suppliers registered yet. Add a supplier in the Suppliers menu first.
            </span>
          ) : undefined
        }
      >
        <ErpSelect
          id={`${idPrefix}-supplier`}
          name="supplier_id"
          required
          disabled={disabled}
          value={supplierId}
          onChange={(e) => onSupplierChange(e.target.value)}
          noMargin={isSheet}
          className={isSheet ? ERP_SPLIT_INPUT_CLASS : "mt-1.5"}
        >
          <option value="">Select supplier...</option>
          {hasArchivedFallback && archivedSupplier ? (
            <option value={archivedSupplier.id}>
              {archivedSupplier.code ? `${archivedSupplier.code} — ` : ""}
              {archivedSupplier.name ?? "Archived supplier"}
            </option>
          ) : null}
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      {selectedSupplier ? (
        isSheet ? (
          <div className="sm:col-span-2 space-y-2.5 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedSupplier.avatar_data_url}
                name={selectedSupplier.name}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent">
                      {selectedSupplier.code}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {selectedSupplier.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
                    <span className="text-muted">
                      Terms{" "}
                      <span className="font-mono font-medium text-ink">
                        NET {selectedSupplier.payment_terms_days}d
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  {selectedSupplier.pic_name ? (
                    <span>PIC {selectedSupplier.pic_name}</span>
                  ) : null}
                  <span>{selectedSupplier.contact_email ?? "No email"}</span>
                  <span>{selectedSupplier.phone_number ?? "No phone"}</span>
                  {selectedSupplier.tax_id_npwp ? (
                    <span className="font-mono text-[11px]">
                      NPWP {selectedSupplier.tax_id_npwp}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="sm:col-span-2 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {selectedSupplier.code} — {selectedSupplier.name}
              </span>
              <ErpStatusBadge tone="neutral" className="bg-surface font-normal">
                Terms: NET {selectedSupplier.payment_terms_days} days
              </ErpStatusBadge>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>Email: {selectedSupplier.contact_email ?? "Not set"}</span>
              <span>WhatsApp / Phone: {selectedSupplier.phone_number ?? "Not set"}</span>
              {selectedSupplier.tax_id_npwp ? (
                <span>NPWP: {selectedSupplier.tax_id_npwp}</span>
              ) : null}
            </div>
          </div>
        )
      ) : null}
    </>
  );
}
