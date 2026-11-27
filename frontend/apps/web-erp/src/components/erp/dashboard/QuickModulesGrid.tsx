import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Building2,
  FileSearch,
  Inbox,
  KeyRound,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import Link from "next/link";

interface QuickModuleCard {
  href: string;
  title: string;
  description: string;
  cta: string;
  icon: LucideIcon;
  tone?: "accent" | "positive";
  tenantAdminOnly?: boolean;
  requiresApprovalsAccess?: boolean;
  requiresPosAccess?: boolean;
}

const QUICK_MODULES: QuickModuleCard[] = [
  {
    href: "/pos",
    title: "Point of Sale",
    description: "Pair DPoP terminals, manage 16-character EOEKs, resolve sync issues, and restore backups.",
    cta: "Open POS Hub",
    icon: MonitorSmartphone,
    tone: "accent",
    requiresPosAccess: true,
  },
  {
    href: "/approvals",
    title: "Approval Inbox",
    description: "Primary DB approval queue, 5-criteria Bulk Approve, SoD escalations, and audit timeline.",
    cta: "Open inbox",
    icon: Inbox,
    requiresApprovalsAccess: true,
  },
  {
    href: "/workspace/controls",
    title: "Controls & SoD",
    description: "Manager Limit, Hard Cap, CV profile downgrade, and 72-hour Auditor Email rotation.",
    cta: "Manage controls",
    icon: SlidersHorizontal,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/activity-log",
    title: "Activity Log",
    description: "Append-only audit trail with keyset pagination and streaming CSV export.",
    cta: "View logs",
    icon: FileSearch,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/members",
    title: "Members & Deputies",
    description: "5-step staff onboarding, branch transfers, and Deputy Approver delegation.",
    cta: "Manage team",
    icon: Users,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/units",
    title: "Units & Branches",
    description: "Business units, branches, WIB/WITA/WIT timezones, and plan quota limits.",
    cta: "Open module",
    icon: Building2,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/roles",
    title: "Roles & Permissions",
    description: "Immutable built-in roles, 9 SoD Task Markers, and custom role templates.",
    cta: "Open module",
    icon: KeyRound,
    tenantAdminOnly: true,
  },
  {
    href: "/profile/security",
    title: "Profile > Security",
    description: "Update password, rotate 6-digit POS PIN, reset TA Online PIN (24h cooldown), and manage 2FA.",
    cta: "Manage security",
    icon: ShieldCheck,
    tone: "positive",
  },
];

interface QuickModulesGridProps {
  isTenantAdmin: boolean;
  canAccessApprovals?: boolean;
  canAccessPos?: boolean;
  canManagePosDevices?: boolean;
  posHref?: string;
}

export function QuickModulesGrid({
  isTenantAdmin,
  canAccessApprovals = true,
  canAccessPos = false,
  canManagePosDevices = false,
  posHref = "/pos",
}: QuickModulesGridProps) {
  const visibleModules = QUICK_MODULES.filter((mod) => {
    if (mod.tenantAdminOnly && !isTenantAdmin) return false;
    if (mod.requiresApprovalsAccess && !canAccessApprovals) return false;
    if (mod.requiresPosAccess && !canAccessPos) return false;
    return true;
  }).map((mod) => {
    if (!mod.requiresPosAccess) return mod;
    return {
      ...mod,
      href: posHref,
      description: canManagePosDevices
        ? mod.description
        : "Closing & Z-Reports, Sync Resolution Center, and quarantined batch reconciliation.",
    };
  });

  return (
    <section className="space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">
        Quick Access: Governance &amp; Approvals
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {visibleModules.map((mod) => {
          const Icon = mod.icon;
          const colorClass = mod.tone === "positive" ? "text-positive" : "text-accent";
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="group rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
            >
              <Icon className={`size-5 ${colorClass}`} aria-hidden />
              <h3 className="mt-3 font-display text-sm font-semibold text-ink">{mod.title}</h3>
              <p className="mt-1 text-xs text-muted">{mod.description}</p>
              <span className={`mt-3 inline-flex items-center gap-1 text-xs font-semibold ${colorClass}`}>
                {mod.cta}{" "}
                <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
