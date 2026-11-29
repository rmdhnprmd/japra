"use client";

import Link from "next/link";
import { ErpNotificationsMenu } from "@/components/erp/header/ErpNotificationsMenu";
import { ErpThemeToggle } from "@/components/erp/header/ErpThemeToggle";
import { ErpSolidIcon } from "@/components/erp/shared/ErpSolidIcon";

interface SidebarUtilityBarProps {
  collapsed: boolean;
  isMfaEnabled: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  onCloseMobile: () => void;
}

const GHOST_BTN_CLASS =
  "inline-flex size-8 items-center justify-center rounded-xl text-ink/80 transition hover:bg-surface hover:text-ink disabled:opacity-50";

function SyncWorkspaceButton({
  onRefresh,
  refreshing,
}: {
  onRefresh?: () => void;
  refreshing: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={!onRefresh}
      aria-label="Sync workspace"
      title="Refresh workspace context"
      className={GHOST_BTN_CLASS}
    >
      <ErpSolidIcon
        name="sync"
        solid={false}
        className={refreshing ? "size-4 animate-spin" : "size-4"}
      />
    </button>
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

      <Link
        href="/profile/security"
        onClick={onCloseMobile}
        aria-label="Security settings"
        title={isMfaEnabled ? "2FA Active · Security Settings" : "2FA Off · Enable 2FA"}
        className={`relative ${GHOST_BTN_CLASS}`}
      >
        <ErpSolidIcon name={isMfaEnabled ? "controls" : "shieldWarning"} solid className="size-4" />
        <span
          aria-hidden
          className={`absolute top-1.5 right-1.5 size-1.5 rounded-full ${
            isMfaEnabled ? "bg-[var(--erp-lime)]" : "bg-warning"
          }`}
        />
      </Link>
    </div>
  );
}
