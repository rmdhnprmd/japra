"use client";

import { ArrowLeft } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { cn } from "@/lib/utils";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

/**
 * Shared quiet-luxury input & textarea styling for ErpSplitCreateShell forms.
 */
export const ERP_SPLIT_INPUT_CLASS =
  "mt-1.5 h-10 bg-surface border-line-strong/80 px-3 text-[13px] shadow-2xs transition focus:border-accent focus:ring-2 focus:ring-accent/15";

export const ERP_SPLIT_TEXTAREA_CLASS =
  "mt-1.5 bg-surface border-line-strong/80 px-3 py-2.5 text-[13px] shadow-2xs transition focus:border-accent focus:ring-2 focus:ring-accent/15";

interface ErpSplitCreateShellProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  subNav: ReactNode;
  feedback: ErpFeedbackHandle;
  loadingMaster?: boolean;
  loadingMessage?: string;
  onSubmit: (e: FormEvent) => void;
  formCanvas: ReactNode;
  dossierRail: ReactNode;
  overlays?: ReactNode;
}

/**
 * Reusable split-pane `/create` shell for ERP master records (e.g. Customer, Supplier).
 * Keeps the standard ErpPageHeader + module folder tabs intact while rendering a flush
 * two-column sheet (left architectural form canvas + right sticky dossier rail).
 */
export function ErpSplitCreateShell({
  title,
  description,
  backHref,
  backLabel,
  subNav,
  feedback,
  loadingMaster = false,
  loadingMessage = "Loading master data...",
  onSubmit,
  formCanvas,
  dossierRail,
  overlays,
}: ErpSplitCreateShellProps) {
  const hasFeedback = Boolean(
    feedback.blockPayload || feedback.errorMessage || feedback.notice,
  );

  return (
    <div className="space-y-5">
      <ErpPageHeader
        title={title}
        description={description}
        actions={
          <ErpLinkButton
            href={backHref}
            variant="secondary"
            rounded="lg"
            className="bg-surface px-3.5"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>{backLabel}</span>
          </ErpLinkButton>
        }
      />

      {subNav}

      <ErpPageSheet flush sheetClassName="overflow-hidden">
        {hasFeedback ? (
          <div className="border-b border-line bg-surface px-5 py-4 sm:px-7 lg:px-9">
            <ErpFeedbackAlerts
              blockPayload={feedback.blockPayload}
              onDismissBlock={() => feedback.setBlockPayload(null)}
              errorMessage={feedback.errorMessage}
              notice={feedback.notice}
            />
          </div>
        ) : null}

        {loadingMaster ? (
          <div className="p-6 sm:p-8">
            <ErpStatusBox message={loadingMessage} />
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_368px]"
          >
            {formCanvas}
            {dossierRail}
          </form>
        )}
      </ErpPageSheet>

      {overlays}
    </div>
  );
}

interface ErpSplitFormCanvasProps {
  className?: string;
  children: ReactNode;
}

/**
 * Left form canvas container with hairline section dividers instead of nested cards.
 */
export function ErpSplitFormCanvas({
  className,
  children,
}: ErpSplitFormCanvasProps) {
  return (
    <div
      className={cn(
        "min-w-0 divide-y divide-line bg-surface px-5 py-6 sm:px-7 sm:py-7 lg:px-9 lg:py-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface ErpSplitFormSectionProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/**
 * Single architectural section inside ErpSplitFormCanvas.
 */
export function ErpSplitFormSection({
  title,
  description,
  actions,
  className,
  children,
}: ErpSplitFormSectionProps) {
  return (
    <section className={cn("py-7 first:pt-0 last:pb-0", className)}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted">{description}</p>
          ) : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
