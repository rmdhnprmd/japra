"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { ArrowLeft, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpAlertScene } from "@/components/erp/shared/ui/ErpAlertScene";
import { ErpBanner } from "@/components/erp/shared/ui/ErpBanner";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { cn } from "@/lib/utils";

export interface ErpDocumentMetaItem {
  label: string;
  value: ReactNode;
  subvalue?: ReactNode;
  mono?: boolean;
}

interface ErpDocumentDetailShellProps {
  backHref: string;
  backLabel: string;
  icon?: ErpIconKey;
  title: string;
  statusBadge?: ReactNode;
  subtitle?: ReactNode;
  headerActions?: ReactNode;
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
  traceSlot?: ReactNode;
  metadataItems?: ReadonlyArray<ErpDocumentMetaItem>;
  children?: ReactNode;
  sidebar?: ReactNode;
}

/**
 * Standardized reusable ERP Document Detail Shell:
 * Back link -> ErpPageHeader -> Feedback Alerts -> Trace Widget -> Metadata Summary Grid -> Detail Content.
 */
export function ErpDocumentDetailShell({
  backHref,
  backLabel,
  icon,
  title,
  statusBadge,
  subtitle,
  headerActions,
  loading = false,
  notFound = false,
  notFoundMessage = "The requested document could not be found or is outside your current branch scope.",
  errorMessage = null,
  onDismissError,
  notice = null,
  onDismissNotice,
  blockPayload = null,
  onDismissBlock,
  onRetry,
  traceSlot,
  metadataItems,
  children,
  sidebar,
}: ErpDocumentDetailShellProps) {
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

      <ErpPageSheet sheetClassName="space-y-6">
        <ErpFeedbackAlerts
          blockPayload={blockPayload}
          onDismissBlock={onDismissBlock ?? (() => {})}
          errorMessage={errorMessage}
          onDismissError={onDismissError}
          notice={notice}
          onDismissNotice={onDismissNotice}
        />

        {loading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading document details">
            <div className="h-44 animate-pulse rounded-2xl border border-line bg-surface-2" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-line bg-surface-2"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface-2" />
          </div>
        ) : notFound ? (
          <ErpAlertScene
            variant="not-found"
            placement="section"
            description={notFoundMessage}
            actions={
              <>
                <ErpLinkButton href={backHref} variant="cta" size="md" rounded="xl" className="px-4">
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
        ) : (
          <>
            {traceSlot}

            {metadataItems && metadataItems.length > 0 ? (
              <section
                aria-label="Document metadata"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
              >
                {metadataItems.map((item) => (
                  <div
                    key={item.label}
                    className="min-w-0 rounded-2xl border border-line bg-surface px-4 py-3.5"
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                      {item.label}
                    </p>
                    <div
                      className={cn(
                        "mt-1 text-sm font-semibold text-ink",
                        item.mono && "font-mono",
                      )}
                    >
                      {item.value}
                    </div>
                    {item.subvalue ? (
                      <p className="mt-0.5 text-[11px] text-muted">{item.subvalue}</p>
                    ) : null}
                  </div>
                ))}
              </section>
            ) : null}

            {sidebar ? (
              <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                <div className="space-y-6 lg:col-span-8">{children}</div>
                <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-24">{sidebar}</aside>
              </div>
            ) : (
              <div className="space-y-6">{children}</div>
            )}

            {errorMessage && onRetry ? (
              <ErpBanner
                tone="warning"
                animate={false}
                icon={<RefreshCw className="size-3.5" aria-hidden />}
                actions={
                  <ErpButton type="button" variant="secondary" size="sm" rounded="lg" onClick={onRetry}>
                    Retry
                  </ErpButton>
                }
              >
                Could not refresh the latest document data.
              </ErpBanner>
            ) : null}
          </>
        )}
      </ErpPageSheet>
    </div>
  );
}
