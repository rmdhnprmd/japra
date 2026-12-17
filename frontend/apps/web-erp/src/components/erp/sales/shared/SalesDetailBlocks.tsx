"use client";

import {
  CustomerLocationBadge,
} from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import {
  ErpDetailBranchField,
  ErpDetailDocumentNumberPill,
  ErpDetailIdentityHeader,
  ErpDetailNotesBlock,
  ErpDetailPartyPicField,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";

interface SalesDetailCustomerIdentityHeaderProps {
  customerId?: string | null;
  customerName?: string | null;
  customerCode?: string | null;
  customerAvatarDataUrl?: string | null;
  customerLocationName?: string | null;
  documentNumber: string;
  documentNumberLabel: string;
}

/**
 * Reusable Quiet Luxury customer identity header for Sales transactional detail sheets
 * (Quotation, Sales Order, Sales Invoice, Credit Note).
 */
export function SalesDetailCustomerIdentityHeader({
  customerId,
  customerName,
  customerCode,
  customerAvatarDataUrl,
  customerLocationName,
  documentNumber,
  documentNumberLabel,
}: SalesDetailCustomerIdentityHeaderProps) {
  const resolvedName = customerName?.trim() || "Customer";
  const resolvedCode = customerCode?.trim();

  return (
    <ErpDetailIdentityHeader
      name={resolvedName}
      href={customerId ? `/sales/customers/${customerId}` : undefined}
      code={resolvedCode || documentNumber}
      codeLabel={resolvedCode ? "customer code" : documentNumberLabel}
      avatarSrc={customerAvatarDataUrl}
      badges={
        <CustomerLocationBadge
          locationName={customerLocationName}
          tone="sky"
          shape="pill"
        />
      }
      aside={
        resolvedCode ? (
          <ErpDetailDocumentNumberPill
            value={documentNumber}
            label={documentNumberLabel}
          />
        ) : undefined
      }
    />
  );
}

/**
 * Reusable Customer PIC detail field with email link and phone fallback.
 */
export function SalesDetailCustomerPicField({
  picName,
  email,
  phone,
}: {
  picName?: string | null;
  email?: string | null;
  phone?: string | null;
}) {
  return (
    <ErpDetailPartyPicField
      label="Customer PIC"
      picName={picName}
      email={email}
      phone={phone}
    />
  );
}

/**
 * Reusable Issuing Branch detail field showing branch name and optional monospace code.
 */
export function SalesDetailBranchField({
  branchName,
  branchCode,
  label = "Issuing Branch",
}: {
  branchName?: string | null;
  branchCode?: string | null;
  label?: string;
}) {
  return (
    <ErpDetailBranchField
      branchName={branchName}
      branchCode={branchCode}
      label={label}
    />
  );
}

/**
 * Hairline-separated notes block placed at the bottom of a Sales detail line-items section.
 */
export function SalesDetailNotesBlock({
  title,
  notes,
}: {
  title: string;
  notes?: string | null;
}) {
  return <ErpDetailNotesBlock title={title} notes={notes} />;
}
