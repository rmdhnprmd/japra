"use client";

import type { LucideIcon } from "lucide-react";
import { Building2, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";

export interface ErpDetailIdentityHeaderProps {
  name: string;
  href?: string;
  code: string;
  codeLabel?: string;
  avatarSrc?: string | null;
  media?: ReactNode;
  badges?: ReactNode;
  aside?: ReactNode;
  className?: string;
}

/**
 * Unboxed architectural identity strip for master-record and transactional detail sheets
 * (avatar/media, entity name, optional badges, copyable monospace code, optional right metadata).
 */
export function ErpDetailIdentityHeader({
  name,
  href,
  code,
  codeLabel = "code",
  avatarSrc = null,
  media,
  badges,
  aside,
  className,
}: ErpDetailIdentityHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-4",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-4">
        {media ?? <ErpUserAvatar src={avatarSrc} name={name} size="lg" />}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold tracking-tight text-ink">
              {href ? (
                <Link
                  href={href}
                  className="transition hover:text-accent hover:underline"
                >
                  {name}
                </Link>
              ) : (
                name
              )}
            </h2>
            {badges}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="font-mono text-xs font-medium tracking-tight text-muted">
              {code}
            </span>
            <ErpCopyButton
              value={code}
              ariaLabel={`Copy ${codeLabel}`}
              title={`Copy ${code}`}
              className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
              iconClassName="size-3"
            />
          </div>
        </div>
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  );
}

export interface ErpDetailFieldGridProps {
  children: ReactNode;
  className?: string;
}

/**
 * Unboxed two-column specification grid for read-only master-record attributes.
 */
export function ErpDetailFieldGrid({
  children,
  className,
}: ErpDetailFieldGridProps) {
  return (
    <dl
      className={cn(
        "grid gap-x-8 gap-y-5 sm:grid-cols-2",
        className,
      )}
    >
      {children}
    </dl>
  );
}

export interface ErpDetailFieldProps {
  icon?: LucideIcon;
  label: string;
  children: ReactNode;
  mono?: boolean;
  muted?: boolean;
  fullWidth?: boolean;
  className?: string;
}

/**
 * Single read-only attribute item inside ErpDetailFieldGrid—uses crisp typographic
 * hierarchy instead of bordered input-like tiles.
 */
export function ErpDetailField({
  icon: Icon,
  label,
  children,
  mono = false,
  muted = false,
  fullWidth = false,
  className,
}: ErpDetailFieldProps) {
  return (
    <div className={cn("min-w-0", fullWidth && "sm:col-span-2", className)}>
      <dt className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
        {Icon ? <Icon className="size-3.5 text-muted/75" aria-hidden /> : null}
        <span>{label}</span>
      </dt>
      <dd
        className={cn(
          "mt-1 text-[13.5px] leading-relaxed",
          mono && "font-mono text-[13px] tabular-nums",
          muted ? "text-muted" : "font-medium text-ink",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/**
 * Compact monospace document-number pill with an inline copy button,
 * placed in overview headers or section action slots.
 */
export function ErpDetailDocumentNumberPill({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-line bg-bg/60 px-2.5 py-1">
      <span className="font-mono text-xs font-medium tracking-tight text-ink">
        {value}
      </span>
      <ErpCopyButton
        value={value}
        ariaLabel={`Copy ${label}`}
        title={`Copy ${value}`}
        className="cursor-pointer p-0.5 text-muted/80 hover:text-ink"
        iconClassName="size-3"
      />
    </div>
  );
}

/**
 * Hairline-separated notes block placed at the bottom of a detail line-items section.
 */
export function ErpDetailNotesBlock({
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

/**
 * Reusable branch detail field showing branch name and optional monospace code.
 */
export function ErpDetailBranchField({
  branchName,
  branchCode,
  label = "Branch",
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

function DetailMailtoLink({ email }: { email: string }) {
  return (
    <a
      href={`mailto:${email}`}
      title={email}
      className="block truncate hover:text-ink hover:underline"
    >
      {email}
    </a>
  );
}

/**
 * Reusable party PIC detail field with mailto link and phone fallback.
 */
export function ErpDetailPartyPicField({
  label = "PIC",
  picName,
  email,
  phone,
}: {
  label?: string;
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
      label={label}
      muted={!resolvedPic && !resolvedEmail && !resolvedPhone}
    >
      {resolvedPic ? (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink" title={resolvedPic}>
            {resolvedPic}
          </p>
          {resolvedEmail ? (
            <div className="mt-0.5 text-xs font-normal text-muted">
              <DetailMailtoLink email={resolvedEmail} />
            </div>
          ) : resolvedPhone ? (
            <p className="mt-0.5 font-mono text-xs font-normal text-muted">
              {resolvedPhone}
            </p>
          ) : null}
        </div>
      ) : resolvedEmail ? (
        <DetailMailtoLink email={resolvedEmail} />
      ) : resolvedPhone ? (
        <span className="font-mono">{resolvedPhone}</span>
      ) : (
        "Not specified"
      )}
    </ErpDetailField>
  );
}
