"use client";

import { ErpNotificationsMenu } from "@/components/erp/header/notifications/ErpNotificationsMenu";
import { ErpThemeToggle } from "@/components/erp/header/ErpThemeToggle";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";

interface SidebarUtilityBarProps {
  collapsed: boolean;
  isMfaEnabled: boolean;
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  onCloseMobile: () => void;
}

const GHOST_ICON_BTN_CLASS =
  "size-8 p-0 text-ink/80 hover:bg-surface hover:text-ink";

function SyncWorkspaceButton({
  onRefresh,
  refreshing,
}: {
  onRefresh?: () => void | Promise<unknown>;
  refreshing: boolean;
}) {
  return (
    <ErpRefreshButton
      refreshing={refreshing}
      disabled={!onRefresh}
      onClick={() => onRefresh?.()}
      variant="ghost"
      size="sm"
      rounded="xl"
      ariaLabel="Sync workspace"
      title="Refresh workspace context"
      toastMessage="Workspace synced"
      toastId="erp-workspace-refresh"
      className={GHOST_ICON_BTN_CLASS}
    />
  );
}

export function SidebarUtilityBar({
  collapsed,
  isMfaEnabled,
  onRefresh,
  refreshing = false,
  onCloseMobile,
}: SidebarUtilityBarProps) {
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1 px-2 py-1.5">
        <ErpNotificationsMenu placement="sidebar" />
        <ErpThemeToggle variant="ghost" />
        <SyncWorkspaceButton onRefresh={onRefresh} refreshing={refreshing} />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-around px-3 py-1.5">
      <SyncWorkspaceButton onRefresh={onRefresh} refreshing={refreshing} />

      <ErpNotificationsMenu placement="sidebar" />

      <ErpThemeToggle variant="ghost" />

      <ErpLinkButton
        href="/profile/security"
        variant="ghost"
        size="xs"
        rounded="xl"
        onClick={onCloseMobile}
        aria-label="Security settings"
        title={isMfaEnabled ? "2FA Active · Security Settings" : "2FA Off · Enable 2FA"}
        className={`relative ${GHOST_ICON_BTN_CLASS}`}
      >
        <ErpSolidIcon name={isMfaEnabled ? "controls" : "shieldWarning"} solid className="size-4" />
        <span
          aria-hidden
          className={`absolute top-1.5 right-1.5 size-1.5 rounded-full ${
            isMfaEnabled ? "bg-[var(--erp-lime)]" : "bg-warning"
          }`}
        />
      </ErpLinkButton>
    </div>
  );
}
