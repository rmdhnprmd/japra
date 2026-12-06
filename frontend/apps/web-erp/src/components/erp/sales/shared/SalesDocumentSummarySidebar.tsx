"use client";

import type { CustomerDto } from "@japra/api-contract";
import { ClipboardList, FileCheck2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { DraftSalesTotals } from "@/components/erp/sales/shared/salesLineUtils";
import { SalesTotalsBreakdown } from "@/components/erp/sales/shared/SalesTotalsBreakdown";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
  type ErpSummaryRowItem,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import type { EffectiveBranchInfo } from "@/components/erp/shared/utils/moduleBranchScope";

export interface SalesSummaryActionButton {
  icon: LucideIcon;
  label: string;
  pendingLabel: string;
  isPending: boolean;
  onClick: () => void;
}

interface SalesDocumentSummarySidebarProps {
  title: string;
  branch: Pick<EffectiveBranchInfo, "code" | "name"> | null;
  customer?: CustomerDto | null;
  extraRows?: ReadonlyArray<ErpSummaryRowItem>;
  selectedItemCount?: number;
  itemsSummaryLabel?: string;
  itemsSummaryValue?: string;
  totals: DraftSalesTotals;
  cancelHref: string;
  canSubmit: boolean;
  submitting: boolean;
  primaryAction: SalesSummaryActionButton;
  secondaryAction?: SalesSummaryActionButton;
  flowNoticeTitle: string;
  flowNotice: ReactNode;
  children?: ReactNode;
}

/**
 * Shared sticky right-column summary sidebar for B2B Sales create pages.
 */
export function SalesDocumentSummarySidebar({
  title,
  branch,
  customer,
  extraRows = [],
  selectedItemCount = 0,
  itemsSummaryLabel = "Items",
  itemsSummaryValue,
  totals,
  cancelHref,
  canSubmit,
  submitting,
  primaryAction,
  secondaryAction,
  flowNoticeTitle,
  flowNotice,
  children,
}: SalesDocumentSummarySidebarProps) {
  const PrimaryIcon = primaryAction.icon;
  const SecondaryIcon = secondaryAction?.icon;
  const resolvedItemsSummary =
    itemsSummaryValue ??
    `${selectedItemCount} SKU · ${totals.totalQty} ${
      totals.totalQty === 1 ? "unit" : "units"
    }`;

  return (
    <ErpDocumentSummarySidebar
      icon={FileCheck2}
      title={title}
      rows={[
        {
          label: "Branch",
          value: branch ? branch.name : "—",
        },
        ...(customer !== undefined
          ? [
              {
                label: "Customer",
                value: customer ? customer.name : "Not selected",
              },
            ]
          : []),
        ...extraRows,
        {
          label: itemsSummaryLabel,
          mono: true,
          bold: false,
          value: resolvedItemsSummary,
        },
      ]}
      totalSection={<SalesTotalsBreakdown totals={totals} />}
      cancelHref={cancelHref}
      actions={
        <>
          <ErpButton
            type="submit"
            size="lg"
            rounded="xl"
            fullWidth
            disabled={submitting || !canSubmit}
            onClick={primaryAction.onClick}
            className="gap-2"
          >
            <PrimaryIcon className="size-3.5" aria-hidden />
            <span>
              {primaryAction.isPending
                ? primaryAction.pendingLabel
                : primaryAction.label}
            </span>
          </ErpButton>

          {secondaryAction && SecondaryIcon ? (
            <ErpButton
              type="submit"
              variant="secondary"
              size="lg"
              rounded="xl"
              fullWidth
              disabled={submitting || !canSubmit}
              onClick={secondaryAction.onClick}
              className="gap-2 font-semibold"
            >
              <SecondaryIcon className="size-3.5 text-muted" aria-hidden />
              <span>
                {secondaryAction.isPending
                  ? secondaryAction.pendingLabel
                  : secondaryAction.label}
              </span>
            </ErpButton>
          ) : null}
        </>
      }
      asideNotice={
        <ErpFormAsideNotice icon={ClipboardList} title={flowNoticeTitle}>
          {flowNotice}
        </ErpFormAsideNotice>
      }
    >
      {children}
    </ErpDocumentSummarySidebar>
  );
}
