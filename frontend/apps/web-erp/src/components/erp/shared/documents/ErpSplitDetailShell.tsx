"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { ArrowLeft, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import {
  ErpButton,
  ErpLinkButton,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpAlertScene } from "@/components/erp/shared/ui/ErpAlertScene";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { cn } from "@/lib/utils";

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

export {
  ErpDetailBranchField,
  ErpDetailDocumentNumberPill,
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailIdentityHeader,
  ErpDetailNotesBlock,
  ErpDetailPartyPicField,
  type ErpDetailFieldGridProps,
  type ErpDetailFieldProps,
  type ErpDetailIdentityHeaderProps,
} from "./ErpDetailPrimitives";

export {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSettlementBar,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailFinancialBlockProps,
  type ErpDetailRailProps,
  type ErpDetailRailSectionProps,
  type ErpDetailSettlementBarProps,
  type ErpDetailSpecRow,
  type ErpDetailStatItem,
} from "./ErpDetailRailPrimitives";
