"use client";

import type { ReactNode } from "react";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import {
  ErpStatusBadge,
  type ErpStatusBadgeProps,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

interface SalesCustomerPartyInput {
  customerName?: string | null;
  customerLocationName?: string | null;
  customerPicName?: string | null;
  customerAvatarDataUrl?: string | null;
  secondaryLabel?: string | null;
}

export interface SalesCustomerDetailPartyInput {
  customer_name?: string | null;
  customer_code?: string | null;
  customer_location_name?: string | null;
  customer_pic_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
}

/**
 * Compact location badge displayed beside a B2B customer name across Sales tables and details.
 */
export function CustomerLocationBadge({
  locationName,
  tone = "surface",
  shape = "rounded",
  className,
}: {
  locationName?: string | null;
  tone?: ErpStatusBadgeTone;
  shape?: ErpStatusBadgeProps["shape"];
  className?: string;
}) {
  const trimmed = locationName?.trim();
  if (!trimmed) return null;

  const isDefaultCompact = tone === "surface" && shape === "rounded";

  return (
    <ErpStatusBadge
      tone={tone}
      shape={shape}
      mono={!isDefaultCompact}
      className={cn(
        isDefaultCompact && "border-line px-1.5 font-medium text-muted",
        className,
      )}
    >
      {trimmed}
    </ErpStatusBadge>
  );
}

/**
 * Reusable phrasing-safe mailto link (or fallback) for B2B customer contact cards.
 */
export function CustomerEmailLink({
  email,
  accent = false,
  truncate = true,
  fallback = null,
}: {
  email?: string | null;
  accent?: boolean;
  truncate?: boolean;
  fallback?: ReactNode;
}) {
  const trimmed = email?.trim();
  if (!trimmed) return <>{fallback}</>;

  return (
    <a
      href={`mailto:${trimmed}`}
      title={trimmed}
      className={cn(
        truncate && "block truncate",
        accent ? "break-all text-accent hover:underline" : "hover:text-ink hover:underline",
      )}
    >
      {trimmed}
    </a>
  );
}

/**
 * Standard Card 1 metadata builder (`Customer` + `code · location`) for Sales document details.
 */
export function buildSalesCustomerMetaCard(
  party: Pick<
    SalesCustomerDetailPartyInput,
    "customer_name" | "customer_code" | "customer_location_name"
  >,
): ErpDocumentMetaItem {
  const customerSubvalue =
    [party.customer_code?.trim(), party.customer_location_name?.trim()]
      .filter(Boolean)
      .join(" · ") || undefined;

  return {
    label: "Customer",
    value: party.customer_name?.trim() || "—",
    subvalue: customerSubvalue,
  };
}

/**
 * Standard Card 2 metadata builder (`Customer PIC` + `email` or phone fallback) for Sales document details.
 */
export function buildSalesCustomerPicMetaCard(
  party: Pick<
    SalesCustomerDetailPartyInput,
    "customer_pic_name" | "customer_email" | "customer_phone"
  >,
): ErpDocumentMetaItem {
  const picName = party.customer_pic_name?.trim() || null;
  const email = party.customer_email?.trim() || null;
  const phone = party.customer_phone?.trim() || null;

  const picContactSubvalue = email ? (
    <CustomerEmailLink email={email} />
  ) : phone ? (
    <span className="block truncate" title={phone}>
      {phone}
    </span>
  ) : undefined;

  return {
    label: "Customer PIC",
    value: picName ? (
      <span className="block truncate" title={picName}>
        {picName}
      </span>
    ) : (
      "—"
    ),
    subvalue: picContactSubvalue,
  };
}

/**
 * Standard document header subtitle (`Customer · Branch`) across Sales detail pages.
 */
export function formatSalesDocumentSubtitle(party: {
  customer_name?: string | null;
  branch_name?: string | null;
}): string {
  const customerName = party.customer_name?.trim() || "Customer";
  const branchName = party.branch_name?.trim();
  return branchName ? `${customerName} · ${branchName}` : customerName;
}

/**
 * Builds consistent Customer cell fields (avatar, location badge, PIC subtitle, tooltip)
 * for ErpDocumentTableList across Quotations, Sales Orders, Invoices, and Credit Notes.
 */
export function buildSalesCustomerPartyRowFields({
  customerName,
  customerLocationName,
  customerPicName,
  customerAvatarDataUrl,
  secondaryLabel,
}: SalesCustomerPartyInput) {
  const partyName = customerName?.trim() || "Customer";
  const location = customerLocationName?.trim() || null;
  const pic = customerPicName?.trim() || null;
  const extra = secondaryLabel?.trim() || null;

  let partySubtext: ReactNode;
  if (pic && extra) {
    partySubtext = (
      <>
        <span>PIC: {pic}</span>
        {" · "}
        <span className="font-mono text-[10.5px]">{extra}</span>
      </>
    );
  } else if (pic) {
    partySubtext = `PIC: ${pic}`;
  } else if (extra) {
    partySubtext = extra;
  }

  return {
    partyName,
    partyTitle: [partyName, location, pic ? `PIC: ${pic}` : null].filter(Boolean).join(" · "),
    partyAvatarSrc: customerAvatarDataUrl ?? null,
    partyBadge: location ? <CustomerLocationBadge locationName={location} /> : undefined,
    partySubtext,
    partySubtextMono: !pic && Boolean(extra),
  };
}

/**
 * Formats compact customer identity text (name, location, PIC, and optional document context)
 * for mobile Sales document cards.
 */
export function formatSalesCustomerCardTitle({
  customerName,
  customerLocationName,
  customerPicName,
  branchName,
  extraParts = [],
}: Omit<SalesCustomerPartyInput, "customerAvatarDataUrl" | "secondaryLabel"> & {
  branchName?: string | null;
  extraParts?: ReadonlyArray<string | null | undefined>;
}): string {
  const name = customerName?.trim() || "Customer";
  const location = customerLocationName?.trim();
  const pic = customerPicName?.trim();
  const header = location ? `${name} (${location})` : name;

  return [
    header,
    pic ? `PIC: ${pic}` : null,
    branchName?.trim() || null,
    ...extraParts.map((part) => part?.trim() || null),
  ]
    .filter(Boolean)
    .join(" · ");
}
