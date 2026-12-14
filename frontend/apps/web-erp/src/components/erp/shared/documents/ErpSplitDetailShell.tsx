"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpAlertScene } from "@/components/erp/shared/ui/ErpAlertScene";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpSplitDetailShellProps {
  backHref: string;
  backLabel: string;
  icon?: ErpIconKey;
  title: string;
  statusBadge?: ReactNode;
  subtitle?: ReactNode;
  headerActions?: ReactNode;
  subNav?: ReactNode;
  loading?: boolean;
  notFound?: boolean;
  notFoundMessage?: string;
  errorMessage?: string | null;
  onDismissError?: () => void;
  notice?: string | null;
  onDismissNotice?: () => void;
  blockPayload?: StructuredBlockPayload | null;
  onDismissBlock?: () => void;
  onRetry?: () => void;
  topBand?: ReactNode;
  mainCanvas?: ReactNode;
  dossierRail?: ReactNode;
  railWidth?: "default" | "wide";
}

/**
 * Reusable Quiet Luxury split-pane detail shell for ERP master records
 * (e.g. Customer, Supplier). Preserves the standard ErpPageHeader and optional
 * module tab bar while rendering a flush two-column sheet (architectural left
 * canvas + sticky right dossier rail) without nested cards.
 */
export function ErpSplitDetailShell({
  backHref,
  backLabel,
  icon,
  title,
  statusBadge,
  subtitle,
  headerActions,
  subNav,
  loading = false,
  notFound = false,
  notFoundMessage = "The requested record could not be found or is outside your current branch scope.",
  errorMessage = null,
  onDismissError,
  notice = null,
  onDismissNotice,
  blockPayload = null,
  onDismissBlock,
  onRetry,
  topBand,
  mainCanvas,
  dossierRail,
  railWidth = "default",
}: ErpSplitDetailShellProps) {
  const splitGridClass =
    railWidth === "wide"
      ? "lg:grid-cols-[minmax(0,1fr)_412px] xl:grid-cols-[minmax(0,1fr)_432px]"
      : "lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_368px]";

  return (
    <div className="space-y-6">
      <ErpPageHeader
        icon={icon}
        title={title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {statusBadge}
            {subtitle ? <span>{subtitle}</span> : null}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ErpLinkButton
              href={backHref}
              variant="ghost"
              size="sm"
              rounded="lg"
              className="gap-1.5"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span>{backLabel}</span>
            </ErpLinkButton>
            {headerActions}
          </div>
        }
      />

      {subNav}

      <ErpPageSheet flush sheetClassName="overflow-hidden">
        <ErpFeedbackAlerts
          variant="flush"
          blockPayload={blockPayload}
          onDismissBlock={onDismissBlock ?? (() => {})}
          errorMessage={errorMessage}
          onDismissError={onDismissError}
          notice={notice}
          onDismissNotice={onDismissNotice}
        />

        {loading ? (
          <div
            className={cn("grid min-w-0", splitGridClass)}
            aria-busy="true"
            aria-label="Loading record details"
          >
            <div className="divide-y divide-line bg-surface px-5 py-6 sm:px-7 sm:py-7 lg:px-9 lg:py-8">
              <div className="space-y-6 pb-7">
                <div className="flex items-center gap-4">
                  <div className="size-12 animate-pulse rounded-full bg-surface-2" />
                  <div className="space-y-2">
                    <div className="h-5 w-48 animate-pulse rounded-md bg-surface-2" />
                    <div className="h-3.5 w-28 animate-pulse rounded-md bg-surface-2" />
                  </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="space-y-2">
                      <div className="h-3 w-20 animate-pulse rounded bg-surface-2" />
                      <div className="h-4 w-40 animate-pulse rounded bg-surface-2" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-4 pt-7">
                <div className="h-5 w-44 animate-pulse rounded-md bg-surface-2" />
                <div className="h-48 animate-pulse rounded-xl border border-line bg-surface-2/60" />
              </div>
            </div>

            <div className="space-y-6 border-t border-line bg-bg/55 px-5 py-6 sm:px-7 sm:py-7 lg:border-t-0 lg:border-l lg:px-7 lg:py-8">
              <div className="space-y-3">
                <div className="h-3 w-24 animate-pulse rounded bg-surface-2" />
                <div className="h-8 w-40 animate-pulse rounded-md bg-surface-2" />
                <div className="h-1.5 w-full animate-pulse rounded-full bg-surface-2" />
              </div>
              <div className="space-y-2.5 border-t border-line pt-6">
                <div className="h-3.5 w-full animate-pulse rounded bg-surface-2" />
                <div className="h-3.5 w-full animate-pulse rounded bg-surface-2" />
              </div>
            </div>
          </div>
        ) : notFound ? (
          <div className="p-6 sm:p-8">
            <ErpAlertScene
              variant="not-found"
              placement="section"
              description={notFoundMessage}
              actions={
                <>
                  <ErpLinkButton
                    href={backHref}
                    variant="cta"
                    size="md"
                    rounded="xl"
                    className="px-4"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    <span>{backLabel}</span>
                  </ErpLinkButton>
                  {onRetry ? (
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="md"
                      rounded="xl"
                      onClick={onRetry}
                      className="min-h-9 gap-1.5 px-3.5"
                    >
                      <RefreshCw className="size-3.5" aria-hidden />
                      <span>Retry</span>
                    </ErpButton>
                  ) : null}
                </>
              }
            />
          </div>
        ) : (
          <>
            {topBand ? (
              <div className="border-b border-line bg-surface px-5 py-5 sm:px-7 sm:py-6 lg:px-9 lg:py-6">
                {topBand}
              </div>
            ) : null}

            <div
              className={cn(
                "grid min-w-0",
                dossierRail && splitGridClass,
              )}
            >
              {mainCanvas}
              {dossierRail}
            </div>

            {errorMessage && onRetry ? (
              <ErpBanner
                tone="warning"
                variant="flush"
                animate={false}
                icon={<RefreshCw className="size-3.5" aria-hidden />}
                className="border-t border-b-0"
                actions={
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    rounded="lg"
                    onClick={onRetry}
                  >
                    Retry
                  </ErpButton>
                }
              >
                Could not refresh the latest record data.
              </ErpBanner>
            ) : null}
          </>
        )}
      </ErpPageSheet>
    </div>
  );
}

interface ErpDetailIdentityHeaderProps {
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

interface ErpDetailFieldGridProps {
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

interface ErpDetailFieldProps {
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

interface ErpDetailRailProps {
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/**
 * Reusable sticky right-hand dossier rail for master-record detail sheets.
 * Separated by a single vertical hairline with a quiet tinted surface—no nested cards.
 */
export function ErpDetailRail({
  children,
  footer,
  className,
}: ErpDetailRailProps) {
  return (
    <aside
      className={cn(
        "flex min-w-0 flex-col border-t border-line bg-bg/55 px-5 py-6 sm:px-7 sm:py-7 lg:border-t-0 lg:border-l lg:px-7 lg:py-8",
        className,
      )}
    >
      <div className="flex flex-1 flex-col lg:sticky lg:top-6">
        <div className="divide-y divide-line">{children}</div>
        {footer ? (
          <div className="mt-auto border-t border-line pt-6">{footer}</div>
        ) : null}
      </div>
    </aside>
  );
}

interface ErpDetailRailSectionProps {
  title?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Single hairline-separated section inside ErpDetailRail.
 */
export function ErpDetailRailSection({
  title,
  className,
  children,
}: ErpDetailRailSectionProps) {
  return (
    <section className={cn("py-6 first:pt-0 last:pb-0", className)}>
      {title ? (
        <h3 className="mb-3.5 text-[13px] font-semibold tracking-tight text-ink">
          {title}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

export interface ErpDetailSpecRow {
  label: string;
  value: ReactNode;
  mono?: boolean;
  tone?: "default" | "positive" | "muted" | "danger" | "warning";
  avatar?: {
    src?: string | null;
    name: string;
  };
}

/**
 * Clean key-value specification list for financial and operational totals inside ErpDetailRail.
 */
export function ErpDetailSpecList({
  rows,
  className,
}: {
  rows: ReadonlyArray<ErpDetailSpecRow>;
  className?: string;
}) {
  return (
    <dl className={cn("space-y-2.5 text-xs", className)}>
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
              "flex min-w-0 items-center justify-end gap-1.5 text-right font-medium",
              row.mono && "font-mono tabular-nums",
              row.tone === "positive"
                ? "text-[var(--tint-ink-mint)]"
                : row.tone === "danger"
                  ? "text-danger"
                  : row.tone === "warning"
                    ? "text-[var(--tint-ink-amber)]"
                    : row.tone === "muted"
                      ? "font-normal text-muted"
                      : "text-ink",
            )}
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

interface ErpDetailFinancialBlockProps {
  totalLabel?: string;
  total: number;
  totalTone?: "default" | "danger" | "muted";
  summaryText?: ReactNode;
  subtotal?: number;
  discount?: number;
  tax?: number;
  taxLabel?: string;
  breakdownRows?: ReadonlyArray<ErpDetailSpecRow>;
  extraRows?: ReadonlyArray<ErpDetailSpecRow>;
  className?: string;
}

/**
 * Reusable Quiet Luxury financial summary block for transactional document detail rails
 * (Quotation, Sales Order, Sales Invoice, Credit Note, Purchase Order, GRN).
 * Mirrors `ErpDocumentSummaryRail` with bold tabular grand total and hairline breakdown.
 */
export function ErpDetailFinancialBlock({
  totalLabel = "Grand Total",
  total,
  totalTone,
  summaryText,
  subtotal = 0,
  discount = 0,
  tax = 0,
  taxLabel = "Tax (PPN)",
  breakdownRows,
  extraRows,
  className,
}: ErpDetailFinancialBlockProps) {
  const defaultBreakdownRows: ErpDetailSpecRow[] = [
    { label: "Subtotal", value: formatIdr(subtotal), mono: true },
    ...(discount > 0
      ? [
          {
            label: "Discount",
            value: `−${formatIdr(discount)}`,
            mono: true,
            tone: "danger" as const,
          },
        ]
      : []),
    { label: taxLabel, value: formatIdr(tax), mono: true },
  ];

  const resolvedRows: ErpDetailSpecRow[] = [
    ...(breakdownRows ?? defaultBreakdownRows),
    ...(extraRows ?? []),
  ];

  const totalClass =
    totalTone === "danger"
      ? "text-danger"
      : totalTone === "muted"
        ? "text-muted line-through decoration-line"
        : total < 0
          ? "text-danger"
          : "text-[var(--tint-ink-mint)]";

  return (
    <div className={className}>
      <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
      <p
        className={cn(
          "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
          totalClass,
        )}
      >
        {formatIdr(total)}
      </p>
      {summaryText ? (
        <p className="mt-1 font-mono text-[11px] tabular-nums text-muted">
          {summaryText}
        </p>
      ) : null}

      <ErpDetailSpecList
        rows={resolvedRows}
        className="mt-4 border-t border-line/70 pt-3.5"
      />
    </div>
  );
}

interface ErpDetailSettlementBarProps {
  label?: string;
  paidAmount: number;
  totalAmount: number;
  isOverdue?: boolean;
  className?: string;
}

/**
 * Hairline-separated settlement progress indicator for AP/AR detail rails.
 */
export function ErpDetailSettlementBar({
  label = "Settlement",
  paidAmount,
  totalAmount,
  isOverdue = false,
  className,
}: ErpDetailSettlementBarProps) {
  const settledPercent =
    totalAmount > 0
      ? Math.min(100, Math.max(0, Math.round((paidAmount / totalAmount) * 100)))
      : 0;

  return (
    <div className={cn("mt-4 border-t border-line/70 pt-3.5", className)}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono font-medium tabular-nums text-ink">
          {settledPercent}%
        </span>
      </div>
      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={settledPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${label} progress`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            settledPercent >= 100
              ? "bg-[var(--tint-ink-mint)]"
              : isOverdue
                ? "bg-warning"
                : "bg-accent",
          )}
          style={{ width: `${settledPercent}%` }}
        />
      </div>
    </div>
  );
}

export interface ErpDetailStatItem {
  label: string;
  value: ReactNode;
}

/**
 * Hairline-divided horizontal stat strip replacing nested rounded mini-cards.
 */
export function ErpDetailStatStrip({
  items,
  className,
}: {
  items: ReadonlyArray<ErpDetailStatItem>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid divide-x divide-line border-t border-line pt-4",
        items.length === 2
          ? "grid-cols-2"
          : items.length === 4
            ? "grid-cols-4"
            : "grid-cols-3",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-2 text-center first:pl-0 last:pr-0">
          <p className="font-mono text-base font-semibold tracking-tight tabular-nums text-ink">
            {item.value}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">{item.label}</p>
        </div>
      ))}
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
