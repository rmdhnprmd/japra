"use client";

import { AlertCircle, Lock, X } from "lucide-react";
import type { FormEvent, ReactNode, RefObject } from "react";
import {
  ERP_SPLIT_TEXTAREA_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpButton,
  ErpFormField,
  ErpTextarea,
  type ErpButtonVariant,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface ErpSheetModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  title: ReactNode;
  titleId: string;
  titleBadge?: ReactNode;
  subtitle?: ReactNode;
  closeDisabled?: boolean;
  panelClassName?: string;
  errorMessage?: string | null;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  footerLeading?: ReactNode;
  footerActions?: ReactNode;
  cancelLabel?: string;
  submitLabel?: ReactNode;
  submitIcon?: ReactNode;
  submitVariant?: ErpButtonVariant;
  submitting?: boolean;
  submitDisabled?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * Quiet-luxury architectural modal shell with a pinned header, scrollable form
 * canvas, and pinned action footer. Designed to pair with ErpSplitFormCanvas /
 * ErpSplitFormSection so edit modals stay visually aligned with `/create` sheets.
 */
export function ErpSheetModal({
  open,
  onClose,
  onExited,
  title,
  titleId,
  titleBadge,
  subtitle,
  closeDisabled = false,
  panelClassName = "w-full max-w-3xl",
  errorMessage,
  onSubmit,
  footerLeading,
  footerActions,
  cancelLabel = "Cancel",
  submitLabel = "Save Changes",
  submitIcon,
  submitVariant = "primary",
  submitting = false,
  submitDisabled = false,
  returnFocusRef,
  children,
}: ErpSheetModalProps) {
  const header = (
    <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-bg/45 px-5 py-4 sm:px-7">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id={titleId}
            className="text-[15px] font-semibold tracking-tight text-ink"
          >
            {title}
          </h2>
          {titleBadge}
        </div>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onClose}
        disabled={closeDisabled || submitting}
        aria-label="Close modal"
        className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );

  const footer = (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-3 border-t border-line bg-bg/55 px-5 py-3.5 sm:px-7",
        footerLeading ? "justify-between" : "justify-end",
      )}
    >
      {footerLeading ? (
        <div className="min-w-0 text-xs text-muted">{footerLeading}</div>
      ) : null}

      <div className="flex items-center gap-2.5">
        {footerActions ?? (
          <>
            <ErpButton
              type="button"
              variant="secondary"
              size="md"
              rounded="xl"
              onClick={onClose}
              disabled={submitting}
              className="bg-surface px-4"
            >
              {cancelLabel}
            </ErpButton>
            <ErpButton
              type={onSubmit ? "submit" : "button"}
              variant={submitVariant}
              size="md"
              rounded="xl"
              disabled={submitting || submitDisabled}
              className="gap-1.5 px-4"
            >
              {submitIcon}
              <span>{submitLabel}</span>
            </ErpButton>
          </>
        )}
      </div>
    </div>
  );

  const errorBanner = errorMessage ? (
    <div
      role="alert"
      className="flex shrink-0 items-start gap-2 border-b border-danger/20 bg-danger-soft/55 px-5 py-2.5 text-xs text-danger-ink sm:px-7"
    >
      <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
      <span className="min-w-0 leading-relaxed">{errorMessage}</span>
    </div>
  ) : null;

  const shellClassName =
    "flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl";

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy={titleId}
      panelClassName={panelClassName}
      returnFocusRef={returnFocusRef}
    >
      {onSubmit ? (
        <form onSubmit={onSubmit} className={shellClassName}>
          {header}
          {errorBanner}
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer}
        </form>
      ) : (
        <div className={shellClassName}>
          {header}
          {errorBanner}
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer}
        </div>
      )}
    </ErpModal>
  );
}

interface ErpLockedCodeBadgeProps {
  code?: string | null;
  title?: string;
  className?: string;
}

/**
 * Compact monospace badge for displaying an editable or unlocked master-record
 * code in a sheet modal header (e.g. an unused COA account code).
 */
export function ErpCodeBadge({
  code,
  title,
  className,
}: ErpLockedCodeBadgeProps) {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return null;

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted",
        className,
      )}
    >
      {normalized}
    </span>
  );
}

/**
 * Compact monospace badge for displaying an immutable master-record code in a
 * sheet modal header (e.g. Customer Code, Supplier Code, SKU).
 */
export function ErpLockedCodeBadge({
  code,
  title = "Code is permanent once registered",
  className,
}: ErpLockedCodeBadgeProps) {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return null;

  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted",
        className,
      )}
    >
      <Lock className="size-3" aria-hidden />
      {normalized}
    </span>
  );
}

interface ErpModalDirtyStatusProps {
  canSubmit: boolean;
  isDirty: boolean;
  incompleteLabel?: string;
  dirtyLabel?: string;
  cleanLabel?: string;
}

/**
 * Compact footer status indicator for edit modals: reports missing required
 * fields, pending unsaved edits, or a clean state.
 */
export function ErpModalDirtyStatus({
  canSubmit,
  isDirty,
  incompleteLabel = "Complete all required fields",
  dirtyLabel = "Unsaved changes",
  cleanLabel = "No unsaved changes",
}: ErpModalDirtyStatusProps) {
  if (!canSubmit) {
    return <span>{incompleteLabel}</span>;
  }

  if (isDirty) {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-ink">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden />
        {dirtyLabel}
      </span>
    );
  }

  return <span>{cleanLabel}</span>;
}

export interface ErpSheetSummaryItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
  tone?: "default" | "positive" | "muted" | "danger";
}

/**
 * Unboxed hairline-divided summary strip for sheet modals (e.g. Current Limit
 * vs Open AR Exposure, or Old vs New stock/price figures) without nested cards.
 */
export function ErpSheetSummaryStrip({
  items,
  className,
}: {
  items: ReadonlyArray<ErpSheetSummaryItem>;
  className?: string;
}) {
  const isFourCol = items.length === 4;

  return (
    <dl
      className={cn(
        "grid gap-y-4",
        isFourCol
          ? "grid-cols-2 gap-x-6 lg:grid-cols-4 lg:gap-x-0 lg:divide-x lg:divide-line"
          : cn("sm:divide-x sm:divide-line", items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"),
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0",
            isFourCol
              ? "lg:px-5 lg:first:pl-0 lg:last:pr-0"
              : "sm:px-5 sm:first:pl-0 sm:last:pr-0",
          )}
        >
          <dt className="text-[11.5px] font-medium text-muted">{item.label}</dt>
          <dd
            className={cn(
              "mt-1 truncate text-base font-semibold tracking-tight",
              item.mono && "font-mono tabular-nums",
              item.tone === "positive"
                ? "text-[var(--tint-ink-mint)]"
                : item.tone === "danger"
                  ? "text-danger"
                  : item.tone === "muted"
                    ? "font-medium text-muted"
                    : "text-ink",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface ErpSheetConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  title: ReactNode;
  titleId: string;
  titleBadge?: ReactNode;
  code?: string | null;
  codeTitle?: string;
  subtitle?: ReactNode;
  panelClassName?: string;
  submitting?: boolean;
  confirmDisabled?: boolean;
  cancelLabel?: string;
  confirmLabel?: ReactNode;
  confirmIcon?: ReactNode;
  confirmVariant?: ErpButtonVariant;
  footerNote?: ReactNode;
  errorTitle?: string;
  errorMessage?: string | null;
  onConfirm: () => void | Promise<unknown>;
  children: ReactNode;
}

/**
 * Quiet-luxury confirmation modal built on ErpSheetModal for destructive or
 * high-impact record actions (e.g. Delete Customer, Delete Supplier, Archive).
 */
export function ErpSheetConfirmModal({
  open,
  onClose,
  onExited,
  returnFocusRef,
  title,
  titleId,
  titleBadge,
  code,
  codeTitle,
  subtitle,
  panelClassName = "w-full max-w-md",
  submitting = false,
  confirmDisabled = false,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  confirmIcon,
  confirmVariant = "danger",
  footerNote,
  errorTitle = "Action Blocked",
  errorMessage,
  onConfirm,
  children,
}: ErpSheetConfirmModalProps) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || confirmDisabled) return;
    void onConfirm();
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      title={title}
      titleId={titleId}
      titleBadge={
        titleBadge ??
        (code ? <ErpLockedCodeBadge code={code} title={codeTitle} /> : undefined)
      }
      subtitle={subtitle}
      panelClassName={panelClassName}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={confirmDisabled}
      cancelLabel={cancelLabel}
      submitLabel={confirmLabel}
      submitIcon={confirmIcon}
      submitVariant={confirmVariant}
      footerLeading={footerNote}
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        {children}

        {errorMessage ? (
          <section role="alert" className="pt-5">
            <ErpGovernanceNote
              icon={AlertCircle}
              tone="danger"
              title={errorTitle}
            >
              <span className="text-danger">{errorMessage}</span>
            </ErpGovernanceNote>
          </section>
        ) : null}
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}

export interface ErpSheetTotalsSummaryProps {
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  taxLabel?: string;
  totalLabel?: string;
  itemsSummary?: string;
  className?: string;
}

/**
 * Unboxed hairline-divided financial totals section for transactional draft
 * edit modals (Quotation, Sales Order, Purchase Order). Matches the Quiet Luxury
 * typography and mint accent of `ErpDocumentSummaryRail` and `ErpDetailFinancialBlock`.
 */
export function ErpSheetTotalsSummary({
  subtotal,
  discount = 0,
  tax,
  total,
  taxLabel = "Estimated PPN",
  totalLabel = "Grand Total",
  itemsSummary,
  className,
}: ErpSheetTotalsSummaryProps) {
  return (
    <section className={cn("py-6 first:pt-0 last:pb-0", className)}>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-8">
        <dl className="space-y-1.5 text-xs sm:max-w-xs">
          <div className="flex items-baseline justify-between gap-6">
            <dt className="text-muted">Subtotal</dt>
            <dd className="font-mono font-medium text-ink tabular-nums">
              {formatIdr(subtotal)}
            </dd>
          </div>
          {discount > 0 ? (
            <div className="flex items-baseline justify-between gap-6">
              <dt className="text-muted">Discount</dt>
              <dd className="font-mono font-medium text-danger-ink tabular-nums">
                −{formatIdr(discount)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-6">
            <dt className="text-muted">{taxLabel}</dt>
            <dd className="font-mono font-medium text-ink tabular-nums">
              {formatIdr(tax)}
            </dd>
          </div>
        </dl>

        <div className="border-t border-line/70 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-8 sm:text-right">
          <p className="text-[11.5px] font-medium text-muted">{totalLabel}</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              total < 0 ? "text-danger" : "text-[var(--tint-ink-mint)]",
            )}
          >
            {formatIdr(total)}
          </p>
          {itemsSummary ? (
            <p className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
              {itemsSummary}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export interface ErpSheetReasonFieldProps {
  id: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  rows?: number;
  disabled?: boolean;
  required?: boolean;
}

/**
 * Reusable reason-gated textarea field for confirmation modals (e.g., GRN
 * reversal, voiding, or rejection workflows) styled with Quiet Luxury split controls.
 */
export function ErpSheetReasonField({
  id,
  name = "reason",
  label = "Reason",
  value,
  onChange,
  placeholder,
  minLength = 3,
  maxLength = 500,
  rows = 3,
  disabled = false,
  required = true,
}: ErpSheetReasonFieldProps) {
  const trimmedLength = value.trim().length;

  return (
    <ErpFormField
      htmlFor={id}
      label={label}
      required={required}
      labelAction={
        <span className="font-mono text-[11px] tabular-nums text-muted">
          {trimmedLength < minLength
            ? `Min. ${minLength} chars`
            : `${value.length}/${maxLength}`}
        </span>
      }
    >
      <ErpTextarea
        id={id}
        name={name}
        rows={rows}
        required={required}
        maxLength={maxLength}
        rounded="xl"
        noMargin
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={ERP_SPLIT_TEXTAREA_CLASS}
      />
    </ErpFormField>
  );
}
