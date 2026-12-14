"use client";

import type { SupplierDetailDto } from "@japra/api-contract";
import {
  CalendarClock,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  Mail,
  MapPin,
  Phone,
  User,
} from "lucide-react";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId } from "@/lib/workspace/formatters";

/**
 * Architectural unboxed supplier profile section displaying identity, billing contact,
 * tax ID, payment terms, disbursement bank account, and quiet audit timestamps.
 */
export function SupplierDetailProfileCard({
  supplier,
}: {
  supplier: SupplierDetailDto;
}) {
  const termsLabel =
    supplier.payment_terms_days === 0
      ? "COD / NET 0 days"
      : `NET ${supplier.payment_terms_days} days`;

  const email = supplier.contact_email?.trim();

  return (
    <section className="py-7 first:pt-0 last:pb-0">
      <ErpDetailIdentityHeader
        name={supplier.name}
        code={supplier.code}
        codeLabel="supplier code"
        avatarSrc={supplier.avatar_data_url}
        badges={
          supplier.bank_change_status === "PENDING_APPROVAL" ? (
            <ErpStatusBadge tone="warning" shape="pill">
              Bank Change Pending Approval
            </ErpStatusBadge>
          ) : undefined
        }
      />

      <ErpDetailFieldGrid className="mt-7 border-t border-line/70 pt-6">
        <ErpDetailField
          icon={User}
          label="PIC Name"
          muted={!supplier.pic_name}
        >
          {supplier.pic_name ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={Mail}
          label="Email Address"
          muted={!email}
          className="break-all"
        >
          {email ? (
            <a
              href={`mailto:${email}`}
              className="font-medium text-accent hover:underline"
            >
              {email}
            </a>
          ) : (
            "—"
          )}
        </ErpDetailField>

        <ErpDetailField
          icon={Phone}
          label="Phone Number"
          mono
          muted={!supplier.phone_number}
        >
          {supplier.phone_number ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Tax ID (NPWP)"
          mono
          muted={!supplier.tax_id_npwp}
        >
          {supplier.tax_id_npwp ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={CalendarClock}
          label="Payment Terms"
          mono
        >
          {termsLabel}
        </ErpDetailField>

        <ErpDetailField
          icon={Landmark}
          label="Bank Code"
          mono
          muted={!supplier.bank_code}
        >
          {supplier.bank_code ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={CreditCard}
          label="Bank Account Number"
          mono
          muted={!supplier.bank_account_number}
        >
          {supplier.bank_account_number ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={User}
          label="Bank Account Holder"
          fullWidth
          muted={!supplier.bank_account_holder}
        >
          {supplier.bank_account_holder ?? "No disbursement account holder recorded."}
        </ErpDetailField>

        <ErpDetailField
          icon={MapPin}
          label="Vendor Address"
          fullWidth
          muted={!supplier.address}
        >
          <span className="whitespace-pre-wrap">
            {supplier.address ?? "No address recorded."}
          </span>
        </ErpDetailField>
      </ErpDetailFieldGrid>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-line/60 pt-4 font-mono text-[11px] tabular-nums text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3 text-muted/70" aria-hidden />
          <span>Registered {formatDateTimeId(supplier.created_at)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3 text-muted/70" aria-hidden />
          <span>Updated {formatDateTimeId(supplier.updated_at)}</span>
        </span>
      </div>
    </section>
  );
}
