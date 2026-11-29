"use client";

import type { ReactNode } from "react";
import type { ResolvedDocumentBrand } from "./documentBrandUtils";

export interface DocumentBrandHeaderMetaRow {
  label: string;
  value: string;
}

export interface DocumentBrandHeaderProps {
  eyebrow?: string;
  brand?: ResolvedDocumentBrand;
  brandName?: string;
  legalName?: string | null;
  showLegalSubtitle?: boolean;
  logoDataUrl?: string | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchAddress?: string | null;
  branchPhone?: string | null;
  documentTitle: string;
  documentNumber: string;
  badge?: ReactNode;
  metaRows?: DocumentBrandHeaderMetaRow[];
}

export function resolveBrandMonogram(name: string): string {
  const clean = name.replace(/^(PT|CV|UD|PD)\.?\s+/i, "").trim();
  const letters = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2);
  return letters || "JP";
}

/**
 * Shared printable A4 document header displaying the resolved company/unit logo,
 * brand name, optional legal subtitle, branch location/contact, and document title.
 */
export function DocumentBrandHeader({
  eyebrow,
  brand,
  brandName,
  legalName,
  showLegalSubtitle,
  logoDataUrl,
  branchName,
  branchCode,
  branchAddress,
  branchPhone,
  documentTitle,
  documentNumber,
  badge,
  metaRows,
}: DocumentBrandHeaderProps) {
  const resolvedBrandName = brandName ?? brand?.brandName ?? "";
  const resolvedLegalName = legalName !== undefined ? legalName : brand?.legalName;
  const resolvedShowLegalSubtitle = showLegalSubtitle ?? brand?.showLegalSubtitle ?? false;
  const resolvedLogoDataUrl = logoDataUrl !== undefined ? logoDataUrl : brand?.logoDataUrl;
  const resolvedBranchName = branchName !== undefined ? branchName : brand?.branchName;
  const resolvedBranchCode = branchCode !== undefined ? branchCode : brand?.branchCode;
  const resolvedBranchAddress =
    branchAddress !== undefined ? branchAddress : brand?.branchAddress;
  const resolvedBranchPhone = branchPhone !== undefined ? branchPhone : brand?.branchPhone;

  const displayBrand = resolvedBrandName.trim() || "Company";
  const branchLabel = `${resolvedBranchName?.trim() || "Branch Office"}${resolvedBranchCode ? ` (${resolvedBranchCode})` : ""}`;
  const cleanLegalSubtitle =
    resolvedShowLegalSubtitle &&
    resolvedLegalName?.trim() &&
    resolvedLegalName.trim().toLowerCase() !== displayBrand.toLowerCase()
      ? resolvedLegalName.trim()
      : null;

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 print:flex-nowrap">
      <div className="flex items-start gap-3.5">
        {resolvedLogoDataUrl ? (
          <div className="flex h-14 max-w-44 shrink-0 items-center justify-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedLogoDataUrl}
              alt={`${displayBrand} logo`}
              className="max-h-14 max-w-44 object-contain"
            />
          </div>
        ) : (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[#423885] bg-[#29215c] font-mono text-sm font-bold tracking-wider text-white shadow-xs">
            {resolveBrandMonogram(displayBrand)}
          </div>
        )}

        <div className="space-y-0.5">
          {eyebrow ? (
            <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#6354c7] uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="text-lg font-bold tracking-tight text-zinc-950">{displayBrand}</h2>
          {cleanLegalSubtitle ? (
            <p className="text-[11px] font-medium text-zinc-600">{cleanLegalSubtitle}</p>
          ) : null}
          <p className="text-xs font-semibold text-zinc-700">{branchLabel}</p>
          {resolvedBranchAddress ? (
            <p className="max-w-sm text-[11px] whitespace-pre-line text-zinc-500">
              {resolvedBranchAddress}
            </p>
          ) : null}
          {resolvedBranchPhone ? (
            <p className="font-mono text-[11px] text-zinc-500">Tel: {resolvedBranchPhone}</p>
          ) : null}
        </div>
      </div>

      <div className="text-right">
        <p className="font-display text-xl font-extrabold tracking-tight text-[#29215c] uppercase">
          {documentTitle}
        </p>
        <p className="mt-0.5 font-mono text-sm font-bold text-zinc-950">{documentNumber}</p>
        {badge ? <div className="mt-1.5 flex justify-end">{badge}</div> : null}
        {metaRows && metaRows.length > 0 ? (
          <div className="mt-2 space-y-0.5 text-[11px] text-zinc-600">
            {metaRows.map((row) => (
              <p key={row.label}>
                <span className="text-zinc-400">{row.label}: </span>
                <span className="font-mono font-semibold text-zinc-800">{row.value}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
