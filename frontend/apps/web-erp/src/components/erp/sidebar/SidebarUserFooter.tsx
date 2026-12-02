"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpPopover } from "@/components/erp/shared/overlays/ErpPopover";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";

interface SidebarUserFooterProps {
  user: WorkspaceContextDto["user"];
  roleLabel: string;
  pathname: string;
  collapsed: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

export function SidebarUserFooter({
  user,
  roleLabel,
  pathname,
  collapsed,
  onCloseMobile,
  onSignOut,
}: SidebarUserFooterProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const avatarUrl = user.avatar_data_url ?? null;
  const identifier = user.email ?? user.staff_id ?? user.username;
  const isSecurityActive = pathname === "/profile/security";

  const avatarNode = <ErpUserAvatar src={avatarUrl} name={user.full_name} size="md" />;

  const flyoutMenu = (
    <ErpPopover
      open={menuOpen}
      onClose={closeMenu}
      dismissRefs={containerRef}
      role="menu"
      ariaLabel="Account menu"
      className={`min-w-[220px] rounded-[16px] p-1.5 ${
        collapsed ? "left-full bottom-2 ml-2" : "right-0 bottom-full mb-2"
      }`}
    >
      <div className="px-2.5 py-1.5">
        <p className="truncate text-xs font-semibold text-ink">{user.full_name}</p>
        <p className="truncate font-mono text-[10.5px] text-muted">{roleLabel}</p>
      </div>
      <div className="my-1 border-t border-line" />
      <Link
        href="/profile/security"
        role="menuitem"
        onClick={() => {
          setMenuOpen(false);
          onCloseMobile();
        }}
        className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
          isSecurityActive
            ? "bg-accent-soft text-accent"
            : "text-ink hover:bg-surface-2"
        }`}
      >
        <ErpSolidIcon name="settings" solid={isSecurityActive} className="size-4" />
        <span>Settings</span>
      </Link>
      <ErpButton
        variant="ghost"
        rounded="xl"
        fullWidth
        role="menuitem"
        onClick={() => {
          setMenuOpen(false);
          onSignOut();
        }}
        className="justify-start gap-2 px-2.5 py-2 text-left text-ink hover:bg-danger-soft hover:text-danger"
      >
        <ErpSolidIcon name="signOut" solid={false} className="size-4" />
        <span>Sign Out</span>
      </ErpButton>
    </ErpPopover>
  );

  if (collapsed) {
    return (
      <div ref={containerRef} className="relative flex justify-center px-2 pt-1 pb-3">
        <ErpButton
          variant="ghost"
          rounded="full"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Account menu"
          title={`${user.full_name} · Account menu`}
          className={`p-0 hover:bg-transparent hover:opacity-90 ${
            isSecurityActive ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--sidebar-bg)]" : ""
          }`}
        >
          {avatarNode}
        </ErpButton>
        {flyoutMenu}
      </div>
    );
  }

  return (
    <div className="px-3 pt-1 pb-3">
      <div
        ref={containerRef}
        className="relative flex items-center justify-between gap-2 rounded-[16px] border border-line/80 bg-surface p-2 shadow-[var(--shadow-card)]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {avatarNode}
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{user.full_name}</p>
            <p className="truncate text-[11px] text-muted">{identifier}</p>
          </div>
        </div>
        <ErpButton
          variant="ghost"
          rounded="xl"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Account menu"
          title="Account menu"
          className="size-8 shrink-0 p-0"
        >
          <ErpSolidIcon name="dotsVertical" solid={false} className="size-4" />
        </ErpButton>
        {flyoutMenu}
      </div>
    </div>
  );
}
