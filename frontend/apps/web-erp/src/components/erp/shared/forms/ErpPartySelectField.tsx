"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ERP_SPLIT_INPUT_CLASS } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpFormField, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";

export interface ErpPartyOption {
  id: string;
  code: string;
  name: string;
  avatar_data_url?: string | null;
  payment_terms_days: number;
  contact_email?: string | null;
  phone_number?: string | null;
  tax_id_npwp?: string | null;
  pic_name?: string | null;
}

export interface ErpPartySelectFieldProps {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  emptyHint: string;
  manageHref?: string;
  manageLabel?: string;
  parties: ReadonlyArray<ErpPartyOption>;
  value: string;
  selectedParty: ErpPartyOption | null;
  archivedFallback?: {
    id: string;
    code?: string | null;
    name?: string | null;
    fallbackName: string;
  } | null;
  onChange: (partyId: string) => void;
  disabled?: boolean;
  variant?: "card" | "sheet";
  showPic?: boolean;
  cardPhoneLabel?: string;
  sheetExtraMetrics?: ReactNode;
  cardExtraBadges?: ReactNode;
  sheetFooter?: ReactNode;
  cardFooter?: ReactNode;
}

/**
 * Shared counterparty selector and contact/terms preview (sheet or card layout)
 * used by Purchasing Supplier and Sales Customer document forms.
 */
export function ErpPartySelectField({
  id,
  name,
  label,
  placeholder,
  emptyHint,
  manageHref,
  manageLabel,
  parties,
  value,
  selectedParty,
  archivedFallback,
  onChange,
  disabled = false,
  variant = "sheet",
  showPic = false,
  cardPhoneLabel = "Phone",
  sheetExtraMetrics,
  cardExtraBadges,
  sheetFooter,
  cardFooter,
}: ErpPartySelectFieldProps) {
  const isSheet = variant === "sheet";
  const hasArchivedFallback = Boolean(
    archivedFallback?.id && !parties.some((p) => p.id === archivedFallback.id),
  );

  return (
    <>
      <ErpFormField
        htmlFor={id}
        label={label}
        required
        className="sm:col-span-2"
        labelAction={
          manageHref && manageLabel ? (
            <Link
              href={manageHref}
              className="text-[11px] font-medium text-accent hover:underline"
            >
              {manageLabel}
            </Link>
          ) : undefined
        }
        hint={
          parties.length === 0 ? (
            <span className="text-warning-ink">{emptyHint}</span>
          ) : undefined
        }
      >
        <ErpSelect
          id={id}
          name={name}
          required
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          noMargin={isSheet}
          className={isSheet ? ERP_SPLIT_INPUT_CLASS : "mt-1.5"}
        >
          <option value="">{placeholder}</option>
          {hasArchivedFallback && archivedFallback ? (
            <option value={archivedFallback.id}>
              {archivedFallback.code ? `${archivedFallback.code} — ` : ""}
              {archivedFallback.name ?? archivedFallback.fallbackName}
            </option>
          ) : null}
          {parties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>

      {selectedParty ? (
        isSheet ? (
          <div className="sm:col-span-2 space-y-2.5 border-y border-line/70 bg-bg/35 px-4 py-3 text-xs">
            <div className="flex items-start gap-3">
              <ErpUserAvatar
                src={selectedParty.avatar_data_url}
                name={selectedParty.name}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-[11px] font-medium text-accent">
                      {selectedParty.code}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {selectedParty.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]">
                    <span className="text-muted">
                      Terms{" "}
                      <span className="font-mono font-medium text-ink">
                        NET {selectedParty.payment_terms_days}d
                      </span>
                    </span>
                    {sheetExtraMetrics}
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  {showPic && selectedParty.pic_name ? (
                    <span>PIC {selectedParty.pic_name}</span>
                  ) : null}
                  <span>{selectedParty.contact_email ?? "No email"}</span>
                  <span>{selectedParty.phone_number ?? "No phone"}</span>
                  {selectedParty.tax_id_npwp ? (
                    <span className="font-mono text-[11px]">
                      NPWP {selectedParty.tax_id_npwp}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {sheetFooter}
          </div>
        ) : (
          <div className="sm:col-span-2 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                {selectedParty.code} — {selectedParty.name}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <ErpStatusBadge tone="surface" className="font-normal">
                  Terms: NET {selectedParty.payment_terms_days} days
                </ErpStatusBadge>
                {cardExtraBadges}
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>Email: {selectedParty.contact_email ?? "Not set"}</span>
              <span>
                {cardPhoneLabel}: {selectedParty.phone_number ?? "Not set"}
              </span>
              {selectedParty.tax_id_npwp ? (
                <span>NPWP: {selectedParty.tax_id_npwp}</span>
              ) : null}
            </div>
            {cardFooter}
          </div>
        )
      ) : null}
    </>
  );
}
