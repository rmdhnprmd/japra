"use client";

import { Building2, UserRound } from "lucide-react";
import { ErpDetailField } from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { cn } from "@/lib/utils";

function SupplierEmailLink({
  email,
  truncate = true,
}: {
  email?: string | null;
  truncate?: boolean;
}) {
  const trimmed = email?.trim();
  if (!trimmed) return null;

  return (
    <a
      href={`mailto:${trimmed}`}
      title={trimmed}
      className={cn(
        truncate && "block truncate",
        "hover:text-ink hover:underline",
      )}
    >
      {trimmed}
    </a>
  );
}

/**
 * Reusable Supplier PIC detail field with email link and phone fallback.
 */
export function PurchasingDetailSupplierPicField({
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
      label="Supplier PIC"
      muted={!resolvedPic && !resolvedEmail && !resolvedPhone}
    >
      {resolvedPic ? (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink" title={resolvedPic}>
            {resolvedPic}
          </p>
          {resolvedEmail ? (
            <div className="mt-0.5 text-xs font-normal text-muted">
              <SupplierEmailLink email={resolvedEmail} />
            </div>
          ) : resolvedPhone ? (
            <p className="mt-0.5 font-mono text-xs font-normal text-muted">
              {resolvedPhone}
            </p>
          ) : null}
        </div>
      ) : resolvedEmail ? (
        <SupplierEmailLink email={resolvedEmail} />
      ) : resolvedPhone ? (
        <span className="font-mono">{resolvedPhone}</span>
      ) : (
        "Not specified"
      )}
    </ErpDetailField>
  );
}

/**
 * Reusable Receiving Branch detail field showing branch name and optional monospace code.
 */
export function PurchasingDetailBranchField({
  branchName,
  branchCode,
  label = "Receiving Branch",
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
 * Hairline-separated notes block placed at the bottom of a Purchasing detail line-items section.
 */
export function PurchasingDetailNotesBlock({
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
