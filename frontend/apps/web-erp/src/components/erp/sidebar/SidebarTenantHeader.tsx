"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSolidIcon } from "@/components/erp/shared/ui/ErpSolidIcon";
import { formatEnumLabel, extractInitials } from "@/lib/workspace/formatters";

interface SidebarTenantHeaderProps {
  tenantName: string;
  logoDataUrl?: string | null;
  subscriptionTier: string;
  unitCount: number;
  branchCount: number;
  unitName: string | null;
  branchName: string | null;
  isTenantAdmin: boolean;
  roleLabel: string;
  roleColorVar: string;
  collapsed: boolean;
  onToggleSidebar?: () => void;
  onCloseMobile: () => void;
}

function TenantBrandMark({
  tenantName,
  logoDataUrl,
  roleColorVar,
  sizeClass,
  radiusClass,
}: {
  tenantName: string;
  logoDataUrl?: string | null;
  roleColorVar: string;
  sizeClass: string;
  radiusClass: string;
}) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center font-mono text-xs font-semibold ${sizeClass} ${radiusClass} ${
        logoDataUrl
          ? "border border-line bg-white p-0.5"
          : "bg-[var(--cta-bg)] text-[var(--cta-ink)]"
      }`}
    >
      {logoDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoDataUrl}
          alt={`${tenantName} logo`}
          className="size-full rounded-[inherit] object-contain"
        />
      ) : (
        extractInitials(tenantName, { pairStrategy: "first-second" })
      )}
      <span
        className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[var(--sidebar-bg)]"
        style={{ backgroundColor: roleColorVar }}
      />
    </span>
  );
}

export function SidebarTenantHeader({
  tenantName,
  logoDataUrl = null,
  subscriptionTier,
  unitCount,
  branchCount,
  unitName,
  branchName,
  isTenantAdmin,
  roleLabel,
  roleColorVar,
  collapsed,
  onToggleSidebar,
  onCloseMobile,
}: SidebarTenantHeaderProps) {
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 px-2 pt-3 pb-2.5">
        <Link
          href="/dashboard"
          title={`${tenantName} · ${roleLabel}`}
          className="transition hover:opacity-90"
        >
          <TenantBrandMark
            tenantName={tenantName}
            logoDataUrl={logoDataUrl}
            roleColorVar={roleColorVar}
            sizeClass="size-9"
            radiusClass="rounded-xl"
          />
        </Link>
        {onToggleSidebar ? (
          <ErpButton
            variant="ghost"
            rounded="xl"
            onClick={onToggleSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="size-8 p-0 hover:bg-surface"
          >
            <ErpSolidIcon name="sidebarToggle" solid={false} className="size-[18px]" />
          </ErpButton>
        ) : null}
      </div>
    );
  }

  const branchSubtitle =
    unitName && branchName ? `${unitName} · ${branchName}` : (branchName ?? "Assigned Branch");

  return (
    <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
      <Link
        href="/dashboard"
        onClick={onCloseMobile}
        className="flex min-w-0 flex-1 items-center gap-2.5 transition hover:opacity-85"
      >
        <TenantBrandMark
          tenantName={tenantName}
          logoDataUrl={logoDataUrl}
          roleColorVar={roleColorVar}
          sizeClass="size-8"
          radiusClass="rounded-[10px]"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[15px] font-semibold tracking-[-0.015em] text-ink">
            {tenantName}
          </p>
          <p className="truncate font-mono text-[10px] text-muted">
            {isTenantAdmin
              ? `${formatEnumLabel(subscriptionTier)} · ${unitCount}U · ${branchCount}B`
              : `${roleLabel.replace(" Staff", "").replace("Branch ", "")} · ${branchSubtitle}`}
          </p>
        </div>
      </Link>

      {onToggleSidebar ? (
        <ErpButton
          variant="ghost"
          rounded="xl"
          onClick={onToggleSidebar}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="hidden size-8 shrink-0 p-0 hover:bg-surface lg:inline-flex"
        >
          <ErpSolidIcon name="sidebarToggle" solid={false} className="size-[18px]" />
        </ErpButton>
      ) : null}

      <ErpButton
        variant="ghost"
        rounded="xl"
        onClick={onCloseMobile}
        aria-label="Close navigation menu"
        className="size-8 shrink-0 p-0 hover:bg-surface lg:hidden"
      >
        <X className="size-4" aria-hidden />
      </ErpButton>
    </div>
  );
}
