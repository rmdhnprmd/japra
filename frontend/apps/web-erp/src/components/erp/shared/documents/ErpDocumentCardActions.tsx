"use client";

import { Download, Mail, MessageCircle, Pencil, Printer, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { cn } from "@/lib/utils";

interface ErpDocumentCardFooterProps {
  left?: ReactNode;
  right?: ReactNode;
  className?: string;
}

/**
 * Standardized document card action bar with a subtle top divider.
 */
export function ErpDocumentCardFooter({ left, right, className }: ErpDocumentCardFooterProps) {
  if (!left && !right) return null;

  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4",
        left ? "justify-between" : "justify-end",
        className,
      )}
    >
      {left ? <div className="flex flex-wrap items-center gap-2">{left}</div> : null}
      {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
    </div>
  );
}

interface SharedDocumentButtonProps {
  label?: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

/**
 * Reusable Print / PDF modal trigger button for ERP document cards.
 */
export function ErpPrintPdfButton({
  label = "Print / PDF",
  disabled = false,
  title,
  onClick,
}: SharedDocumentButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="bg-transparent"
    >
      <Printer className="size-3.5 text-muted" aria-hidden />
      <span>{label}</span>
    </ErpButton>
  );
}

interface ErpDownloadPdfButtonProps extends SharedDocumentButtonProps {
  loading?: boolean;
  loadingLabel?: string;
}

/**
 * Reusable direct PDF download button for ERP document cards.
 */
export function ErpDownloadPdfButton({
  label = "Download PDF",
  loading = false,
  loadingLabel = "PDF...",
  disabled = false,
  title,
  onClick,
}: ErpDownloadPdfButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      disabled={disabled || loading}
      onClick={onClick}
      title={title}
      className="bg-transparent"
    >
      <Download className="size-3.5 text-muted" aria-hidden />
      <span>{loading ? loadingLabel : label}</span>
    </ErpButton>
  );
}

/**
 * Reusable WhatsApp document share button for ERP document cards.
 */
export function ErpWhatsappButton({
  label = "WhatsApp",
  disabled = false,
  title,
  onClick,
}: SharedDocumentButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="bg-transparent disabled:cursor-not-allowed disabled:border-line disabled:text-muted"
    >
      <MessageCircle className="size-3.5 text-positive" aria-hidden />
      <span>{label}</span>
    </ErpButton>
  );
}

/**
 * Reusable Email document share button for ERP document cards.
 */
export function ErpEmailButton({
  label = "Email",
  disabled = false,
  title,
  onClick,
}: SharedDocumentButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="bg-transparent disabled:cursor-not-allowed disabled:border-line disabled:text-muted"
    >
      <Mail className="size-3.5 text-muted" aria-hidden />
      <span>{label}</span>
    </ErpButton>
  );
}

/**
 * Reusable secondary edit-draft button for ERP document cards.
 */
export function ErpEditDraftButton({
  label = "Edit Draft",
  disabled = false,
  title,
  onClick,
}: SharedDocumentButtonProps) {
  return (
    <ErpButton
      variant="secondary"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="bg-transparent"
    >
      <Pencil className="size-3.5 text-muted" aria-hidden />
      <span>{label}</span>
    </ErpButton>
  );
}

/**
 * Reusable danger cancel-draft button for ERP document cards.
 */
export function ErpCancelDraftButton({
  label = "Cancel Draft",
  disabled = false,
  title,
  onClick,
}: SharedDocumentButtonProps) {
  return (
    <ErpButton
      variant="danger"
      size="sm"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="font-medium"
    >
      <XCircle className="size-3.5" aria-hidden />
      <span>{label}</span>
    </ErpButton>
  );
}
