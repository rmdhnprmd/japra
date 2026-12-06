"use client";

import { Building2, UserRound } from "lucide-react";
import {
  CustomerEmailLink,
  CustomerLocationBadge,
} from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import {
  ErpDetailField,
  ErpDetailIdentityHeader,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";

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
          <div className="flex items-center gap-1.5 rounded-lg border border-line bg-bg/60 px-2.5 py-1">
            <span className="font-mono text-xs font-medium tracking-tight text-ink">
              {documentNumber}
            </span>
            <ErpCopyButton
              value={documentNumber}
              ariaLabel={`Copy ${documentNumberLabel}`}
              title={`Copy ${documentNumber}`}
              className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
              iconClassName="size-3"
            />
          </div>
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
  const resolvedPic = picName?.trim() || null;
  const resolvedEmail = email?.trim() || null;
  const resolvedPhone = phone?.trim() || null;

  return (
    <ErpDetailField
      icon={UserRound}
      label="Customer PIC"
      muted={!resolvedPic && !resolvedEmail && !resolvedPhone}
    >
      {resolvedPic ? (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink" title={resolvedPic}>
            {resolvedPic}
          </p>
          {resolvedEmail ? (
            <div className="mt-0.5 text-xs font-normal text-muted">
              <CustomerEmailLink email={resolvedEmail} />
            </div>
          ) : resolvedPhone ? (
            <p className="mt-0.5 font-mono text-xs font-normal text-muted">
              {resolvedPhone}
            </p>
          ) : null}
        </div>
      ) : resolvedEmail ? (
        <CustomerEmailLink email={resolvedEmail} />
      ) : resolvedPhone ? (
        <span className="font-mono">{resolvedPhone}</span>
      ) : (
        "Not specified"
      )}
    </ErpDetailField>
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
  const resolvedName = branchName?.trim() || null;
  const resolvedCode = branchCode?.trim() || null;

  return (
    <ErpDetailField icon={Building2} label={label} muted={!resolvedName}>
      {resolvedName ? (
        <span className="inline-flex flex-wrap items-baseline gap-1.5">
          <span>{resolvedName}</span>
          {resolvedCode ? (
            <span className="font-mono text-xs font-normal text-muted">
              ({resolvedCode})
            </span>
          ) : null}
        </span>
      ) : (
        "Not specified"
      )}
    </ErpDetailField>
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
  const trimmed = notes?.trim();
  if (!trimmed) return null;

  return (
    <div className="mt-6 border-t border-line/80 pt-5">
      <h4 className="text-xs font-semibold tracking-tight text-ink">{title}</h4>
      <p className="mt-1.5 max-w-[70ch] whitespace-pre-wrap text-[13px] leading-relaxed text-muted">
        {trimmed}
      </p>
    </div>
  );
}
