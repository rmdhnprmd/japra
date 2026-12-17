"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ShieldAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export interface ErpDocumentSummarySpecRow {
  label: string;
  value: string;
  mono?: boolean;
  avatar?: {
    src?: string | null;
    name: string;
  };
}

export interface ErpDocumentSummaryAction {
  icon: LucideIcon;
  label: string;
  pendingLabel: string;
  isPending: boolean;
  onClick?: () => void;
}

export interface ErpDocumentSummaryBreakdownRow {
  label: string;
  value: string;
  tone?: "default" | "muted" | "positive" | "danger" | "warning";
}

export interface ErpDocumentSummaryTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface ErpDocumentSummaryGovernance {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
}

const BREAKDOWN_TONE_CLASSES: Record<
  NonNullable<ErpDocumentSummaryBreakdownRow["tone"]>,
  string
> = {
  default: "text-ink",
  muted: "font-normal text-muted",
  positive: "text-[var(--tint-ink-mint)]",
  danger: "text-danger-ink",
  warning: "text-warning-ink",
};

export function SummaryTotalsSection({
  totalLabel,
  totals,
  breakdownRows,
  itemsSummary,
}: {
  totalLabel: string;
  totals: ErpDocumentSummaryTotals;
  breakdownRows?: ReadonlyArray<ErpDocumentSummaryBreakdownRow>;
  itemsSummary: string;
}) {
  return (
    <div className="border-t border-line py-5">
      <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
          totals.total < 0
            ? "text-danger"
            : "text-[var(--tint-ink-mint)]",
        )}
      >
        {formatIdr(totals.total)}
      </p>
      <p className="mt-1 font-mono text-[11px] text-muted tabular-nums">
        {itemsSummary}
      </p>

      <dl className="mt-4 space-y-1.5 border-t border-line/70 pt-3.5 text-xs">
        {breakdownRows ? (
          breakdownRows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">{row.label}</dt>
              <dd
                className={cn(
                  "font-mono font-medium tabular-nums",
                  BREAKDOWN_TONE_CLASSES[row.tone ?? "default"],
                )}
              >
                {row.value}
              </dd>
            </div>
          ))
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(totals.subtotal)}
              </dd>
            </div>
            {totals.discount > 0 ? (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Discount</dt>
                <dd className="font-mono font-medium text-danger-ink tabular-nums">
                  −{formatIdr(totals.discount)}
                </dd>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Estimated PPN</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {formatIdr(totals.tax)}
              </dd>
            </div>
          </>
        )}
      </dl>
    </div>
  );
}

export function SummaryMetadataRowsSection({
  rows,
}: {
  rows: ReadonlyArray<ErpDocumentSummarySpecRow>;
}) {
  if (rows.length === 0) return null;

  return (
    <dl className="space-y-2.5 border-t border-line py-5 text-xs">
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "flex justify-between gap-4",
            row.avatar ? "items-center" : "items-baseline",
          )}
        >
          <dt className="shrink-0 text-muted">{row.label}</dt>
          <dd
            className={cn(
              "flex min-w-0 items-center justify-end gap-1.5 text-right font-medium text-ink",
              row.mono && "font-mono text-[11.5px] tabular-nums",
              (row.value === "—" || row.value === "Not selected") &&
                "font-normal text-muted",
            )}
            title={
              row.value !== "—" && row.value !== "Not selected"
                ? row.value
                : undefined
            }
          >
            {row.avatar ? (
              <ErpUserAvatar
                src={row.avatar.src}
                name={row.avatar.name}
                size="xs"
              />
            ) : null}
            <span className="truncate">{row.value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SummarySignatureSection({
  signatureUser,
  signatureTitle,
  signatureMissingDescription,
}: {
  signatureUser?: WorkspaceContextDto["user"];
  signatureTitle: string;
  signatureMissingDescription: string;
}) {
  if (!signatureUser?.requires_signature) return null;

  return (
    <div className="border-t border-line py-5">
      {signatureUser.has_signature && signatureUser.signature_data_url ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-ink">
              {signatureTitle}
            </span>
            <ErpStatusBadge
              tone="mint"
              className="px-2 text-[9.5px] font-medium"
            >
              Auto-Attached
            </ErpStatusBadge>
          </div>
          <div className="flex h-12 items-center justify-center rounded-lg border border-line bg-white px-2 py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={signatureUser.signature_data_url}
              alt="Your signature"
              className="max-h-9 max-w-full object-contain"
            />
          </div>
        </div>
      ) : (
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="warning"
          title="Digital signature not set"
        >
          <p>{signatureMissingDescription}</p>
          <Link
            href="/profile/security?tab=signature"
            className="mt-1 inline-block font-medium text-accent hover:underline"
          >
            Set Up Signature in Settings →
          </Link>
        </ErpGovernanceNote>
      )}
    </div>
  );
}
