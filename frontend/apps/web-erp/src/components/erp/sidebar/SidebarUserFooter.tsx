"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { LogOut, Settings } from "lucide-react";
import Link from "next/link";

interface SidebarUserFooterProps {
  user: WorkspaceContextDto["user"];
  roleLabel: string;
  pathname: string;
  collapsed: boolean;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JE";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function SidebarUserFooter({
  user,
  roleLabel,
  pathname,
  collapsed,
  onCloseMobile,
  onSignOut,
}: SidebarUserFooterProps) {
  const initials = getInitials(user.full_name);
  const avatarUrl = user.avatar_data_url ?? null;
  const subtitle = `${roleLabel} · ${user.email ?? user.staff_id ?? user.username}`;

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5 border-t border-line px-2 py-2.5">
        <Link
          href="/profile/security"
          onClick={onCloseMobile}
          title={`${user.full_name} — Profile > Security`}
          className={`flex size-8 items-center justify-center overflow-hidden rounded-full bg-[var(--cta-bg)] font-mono text-[11px] font-semibold text-[var(--cta-ink)] ring-offset-2 transition hover:opacity-90 ${
            pathname === "/profile/security" ? "ring-2 ring-accent" : ""
          }`}
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt={user.full_name} className="size-full object-cover" />
          ) : (
            initials
          )}
        </Link>
        <button
          type="button"
          onClick={onSignOut}
          title="Sign Out"
          aria-label="Sign Out"
          className="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
        >
          <LogOut className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-line p-2.5">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/50 p-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={user.full_name}
              className="size-8 shrink-0 rounded-full border border-line object-cover"
            />
          ) : (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--cta-bg)] font-mono text-[11px] font-semibold text-[var(--cta-ink)]">
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{user.full_name}</p>
            <p className="truncate text-[10.5px] text-muted">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Link
            href="/profile/security"
            onClick={onCloseMobile}
            title="Profile > Security"
            aria-label="Profile > Security"
            className={`rounded-lg p-1.5 transition ${
              pathname === "/profile/security"
                ? "bg-accent-soft text-accent"
                : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            <Settings className="size-4" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="rounded-lg p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
