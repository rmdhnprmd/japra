"use client";

import { ArrowLeft } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

interface ErpDocumentCreateShellProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  subNav: ReactNode;
  feedback: ErpFeedbackHandle;
  loadingMaster?: boolean;
  loadingMessage?: string;
  onSubmit: (e: FormEvent) => void;
  detailsSection: ReactNode;
  linesSection?: ReactNode;
  wrapLinesSection?: boolean;
  sidebar: ReactNode;
  overlays?: ReactNode;
}

/**
 * Shared two-column `/create` shell for ERP documents and master records.
 */
export function ErpDocumentCreateShell({
  title,
  description,
  backHref,
  backLabel,
  subNav,
  feedback,
  loadingMaster = false,
  loadingMessage = "Loading master data...",
  onSubmit,
  detailsSection,
  linesSection,
  wrapLinesSection = true,
  sidebar,
  overlays,
}: ErpDocumentCreateShellProps) {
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

      <ErpPageSheet sheetClassName="space-y-5">
        <ErpFeedbackAlerts
          blockPayload={feedback.blockPayload}
          onDismissBlock={() => feedback.setBlockPayload(null)}
          errorMessage={feedback.errorMessage}
          onDismissError={() => feedback.setErrorMessage(null)}
          notice={feedback.notice}
          onDismissNotice={() => feedback.setNotice(null)}
        />

        {loadingMaster ? (
          <ErpStatusBox message={loadingMessage} />
        ) : (
          <form onSubmit={onSubmit} className="grid gap-5 lg:grid-cols-12 lg:items-start">
            <div className="space-y-5 lg:col-span-8">
              {detailsSection}
              {linesSection ? (
                wrapLinesSection ? (
                  <section className="rounded-2xl border border-line bg-surface p-5">
                    {linesSection}
                  </section>
                ) : (
                  linesSection
                )
              ) : null}
            </div>
            {sidebar}
          </form>
        )}
      </ErpPageSheet>

      {overlays}
    </div>
  );
}

