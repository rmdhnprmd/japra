"use client";

import type { FormEvent, ReactNode } from "react";
import { ErpDocumentCreateShell } from "@/components/erp/shared/documents/ErpDocumentCreateShell";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

interface PurchasingDocumentCreateShellProps {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  feedback: ErpFeedbackHandle;
  loadingMaster?: boolean;
  loadingMessage?: string;
  onSubmit: (e: FormEvent) => void;
  detailsSection: ReactNode;
  sidebar: ReactNode;
  linesSection?: ReactNode;
  wrapLinesSection?: boolean;
  overlays?: ReactNode;
}

/**
 * Shared two-column `/create` shell for Purchasing documents
 * (Purchase Orders, Supplier Bills, GRNs, and Supplier master records).
 *
 * Mirrors `SalesDocumentCreateShell` for the Purchasing module:
 * - Hardwires `<PurchasingSubNav />` as the sub-navigation
 * - Passes all remaining props through to `ErpDocumentCreateShell`
 */
export function PurchasingDocumentCreateShell({
  title,
  description,
  backHref,
  backLabel,
  feedback,
  loadingMaster = false,
  loadingMessage = "Loading suppliers and catalog...",
  onSubmit,
  detailsSection,
  sidebar,
  linesSection,
  wrapLinesSection,
  overlays,
}: PurchasingDocumentCreateShellProps) {
  return (
    <ErpDocumentCreateShell
      title={title}
      description={description}
      backHref={backHref}
      backLabel={backLabel}
      subNav={<PurchasingSubNav />}
      feedback={feedback}
      loadingMaster={loadingMaster}
      loadingMessage={loadingMessage}
      onSubmit={onSubmit}
      detailsSection={detailsSection}
      linesSection={linesSection}
      wrapLinesSection={wrapLinesSection}
      sidebar={sidebar}
      overlays={overlays}
    />
  );
}
