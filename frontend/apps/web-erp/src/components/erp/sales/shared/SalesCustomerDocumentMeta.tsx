"use client";

import type { ReactNode } from "react";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { CustomerEmailLink, CustomerLocationBadge } from "./SalesCustomerPartyBadges";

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
 * Standard document header subtitle (`Customer · PIC: <name>`) across Sales detail pages.
 */
export function formatSalesDocumentSubtitle(party: {
  customer_name?: string | null;
  customer_pic_name?: string | null;
}): string {
  const customerName = party.customer_name?.trim() || "Customer";
  const picName = party.customer_pic_name?.trim();
  return picName ? `${customerName} · PIC: ${picName}` : customerName;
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
