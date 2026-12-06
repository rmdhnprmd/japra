"use client";

import type { CustomerDetailDto } from "@japra/api-contract";
import {
  Building,
  CalendarClock,
  Clock,
  FileText,
  Mail,
  MapPin,
  Phone,
  User,
} from "lucide-react";
import {
  CustomerEmailLink,
  CustomerLocationBadge,
} from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { formatDateTimeId } from "@/lib/workspace/formatters";

/**
 * Architectural unboxed customer profile section displaying identity, billing contact,
 * tax ID, payment terms, address, and quiet audit timestamps.
 */
export function CustomerDetailProfileCard({
  customer,
}: {
  customer: CustomerDetailDto;
}) {
  const termsLabel =
    customer.payment_terms_days === 0
      ? "COD / NET 0 days"
      : `NET ${customer.payment_terms_days} days`;

  return (
    <section className="py-7 first:pt-0 last:pb-0">
      <ErpDetailIdentityHeader
        name={customer.name}
        code={customer.code}
        codeLabel="customer code"
        avatarSrc={customer.avatar_data_url}
        badges={
          <CustomerLocationBadge
            locationName={customer.location_name}
            tone="sky"
            shape="pill"
          />
        }
      />

      <ErpDetailFieldGrid className="mt-7 border-t border-line/70 pt-6">
        <ErpDetailField
          icon={User}
          label="PIC Name"
          muted={!customer.pic_name}
        >
          {customer.pic_name ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={Building}
          label="Location"
          muted={!customer.location_name}
        >
          {customer.location_name ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={Mail}
          label="Email Address"
          muted={!customer.contact_email}
          className="break-all"
        >
          <CustomerEmailLink
            email={customer.contact_email}
            accent
            truncate={false}
            fallback="—"
          />
        </ErpDetailField>

        <ErpDetailField
          icon={Phone}
          label="Phone Number"
          mono
          muted={!customer.phone_number}
        >
          {customer.phone_number ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Tax ID (NPWP)"
          mono
          muted={!customer.tax_id_npwp}
        >
          {customer.tax_id_npwp ?? "—"}
        </ErpDetailField>

        <ErpDetailField
          icon={CalendarClock}
          label="Payment Terms"
          mono
        >
          {termsLabel}
        </ErpDetailField>

        <ErpDetailField
          icon={MapPin}
          label="Billing & Shipping Address"
          fullWidth
          muted={!customer.address}
        >
          <span className="whitespace-pre-wrap">
            {customer.address ?? "No address recorded."}
          </span>
        </ErpDetailField>
      </ErpDetailFieldGrid>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-line/60 pt-4 font-mono text-[11px] tabular-nums text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3 text-muted/70" aria-hidden />
          <span>Registered {formatDateTimeId(customer.created_at)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3 text-muted/70" aria-hidden />
          <span>Updated {formatDateTimeId(customer.updated_at)}</span>
        </span>
      </div>
    </section>
  );
}
