"use client";

import { Download, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpFeedbackAlerts } from "./ErpFeedbackAlerts";
import { ErpPageSheet } from "./ErpPageSheet";
import { ErpRefreshButton } from "./ErpRefreshButton";
import { ErpButton, ErpLinkButton } from "../forms/ErpFormPrimitives";
import { ErpPageHeader } from "../navigation/ErpPageHeader";
import { ErpSearchInput } from "../forms/ErpSearchInput";
import { ErpStatusBox } from "./ErpStatusBox";
import {
  ErpTablePaginationProvider,
  type ErpTablePaginationProps,
} from "./ErpTablePagination";
import { ErpTabBar, type ErpButtonTabItem } from "../navigation/ErpTabBar";
import type { useErpFeedback } from "../hooks/useErpFeedback";
import type { ErpRedirectBanner } from "../hooks/useErpRedirectBanner";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

export interface ErpListSearchConfig {
  id: string;
  name?: string;
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  containerClassName?: string;
}

export interface ErpListCreateAction {
  href: string;
  label: string;
  visible?: boolean;
}

export interface ErpListRefreshAction {
  refreshing?: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel?: string;
}

export interface ErpListExportAction {
  exporting?: boolean;
  disabled?: boolean;
  onClick: () => void;
  label?: string;
}

export interface ErpListTabsConfig<T extends string> {
  ariaLabel: string;
  activeKey: T;
  onChange: (key: T) => void;
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  className?: string;
}

interface ErpListWorkspaceShellProps<T extends string> {
  title: string;
  description: ReactNode;
  search?: ErpListSearchConfig;
  createAction?: ErpListCreateAction;
  refreshAction?: ErpListRefreshAction;
  exportAction?: ErpListExportAction;
  headerActions?: ReactNode;
  sheetActions?: ReactNode;
  /** Where to render the built-in search & create toolbar (defaults to "header"). */
  actionsPlacement?: "header" | "sheet";
  subNav?: ReactNode;
  tabs?: ErpListTabsConfig<T>;
  feedback: ErpFeedbackHandle;
  redirectBanner?: ErpRedirectBanner | null;
  onDismissRedirectBanner?: () => void;
  beforeContent?: ReactNode;
  loading: boolean;
  loadingMessage: string;
  pagination?: ErpTablePaginationProps;
  sideSlot?: ReactNode;
  className?: string;
  children: ReactNode;
  overlays?: ReactNode;
}

/**
 * Shared layout shell for ERP list workspaces combining page header, search, create CTA,
 * sub-navigation, status tabs, feedback/redirect alerts, loading state, and overlays.
 */
export function ErpListWorkspaceShell<T extends string = string>({
  title,
  description,
  search,
  createAction,
  refreshAction,
  exportAction,
  headerActions,
  sheetActions,
  actionsPlacement = "header",
  subNav,
  tabs,
  feedback,
  redirectBanner,
  onDismissRedirectBanner,
  beforeContent,
  loading,
  loadingMessage,
  pagination,
  sideSlot,
  className,
  children,
  overlays,
}: ErpListWorkspaceShellProps<T>) {
  const activeErrorMessage =
    feedback.errorMessage ?? (redirectBanner?.kind === "error" ? redirectBanner.text : null);
  const activeNotice =
    feedback.notice ?? (redirectBanner?.kind === "notice" ? redirectBanner.text : null);

  const showCreate = Boolean(createAction && createAction.visible !== false);
  const builtInActions =
    search || refreshAction || exportAction || showCreate ? (
      <div className="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
        {search ? (
          <ErpSearchInput
            id={search.id}
            name={search.name}
            aria-label={search.ariaLabel}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder}
            containerClassName={cn("min-w-0 w-full", search.containerClassName ?? "sm:w-64")}
          />
        ) : null}
        {refreshAction ? (
          <ErpRefreshButton
            refreshing={Boolean(refreshAction.refreshing)}
            disabled={refreshAction.disabled}
            onClick={refreshAction.onClick}
            ariaLabel={refreshAction.ariaLabel}
            rounded="xl"
            className="size-9 shrink-0 px-0"
          />
        ) : null}
        {exportAction ? (
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            rounded="xl"
            className="min-h-9 shrink-0 gap-1.5 whitespace-nowrap px-3.5"
            disabled={exportAction.disabled || exportAction.exporting}
            onClick={exportAction.onClick}
          >
            <Download className="size-3.5 shrink-0" aria-hidden />
            <span>
              {exportAction.exporting ? "Exporting..." : (exportAction.label ?? "Export CSV")}
            </span>
          </ErpButton>
        ) : null}
        {showCreate && createAction ? (
          <ErpLinkButton href={createAction.href}>
            <Plus className="size-3.5" aria-hidden />
            <span>{createAction.label}</span>
          </ErpLinkButton>
        ) : null}
      </div>
    ) : undefined;

  const resolvedHeaderActions =
    headerActions ?? (actionsPlacement === "header" ? builtInActions : undefined);
  const resolvedSheetActions =
    sheetActions ?? (actionsPlacement === "sheet" ? builtInActions : undefined);

  return (
    <>
      <div className={cn("space-y-5", className)}>
        <ErpPageHeader title={title} description={description} actions={resolvedHeaderActions} />
        {subNav}
        <ErpPageSheet sideSlot={sideSlot} sheetClassName="space-y-5">
          {tabs ? (
            <ErpTabBar<T>
              ariaLabel={tabs.ariaLabel}
              activeKey={tabs.activeKey}
              onChange={tabs.onChange}
              items={tabs.items}
              actions={resolvedSheetActions}
              className={tabs.className}
            />
          ) : resolvedSheetActions ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {resolvedSheetActions}
            </div>
          ) : null}
          <ErpFeedbackAlerts
            blockPayload={feedback.blockPayload}
            onDismissBlock={() => feedback.setBlockPayload(null)}
            errorMessage={activeErrorMessage}
            onDismissError={
              feedback.errorMessage
                ? () => feedback.setErrorMessage(null)
                : onDismissRedirectBanner
            }
            notice={activeNotice}
            onDismissNotice={
              feedback.notice
                ? () => feedback.setNotice(null)
                : onDismissRedirectBanner
            }
          />
          {beforeContent}
          {loading ? (
            <ErpStatusBox message={loadingMessage} />
          ) : (
            <ErpTablePaginationProvider value={pagination}>
              {children}
            </ErpTablePaginationProvider>
          )}
        </ErpPageSheet>
      </div>
      {overlays}
    </>
  );
}
