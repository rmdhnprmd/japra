import Link from "next/link";
import { ErpSolidIcon, type ErpIconKey } from "../shared/ui/ErpSolidIcon";
import { ErpCardActionPill } from "./widgets/ErpPills";

interface QuickModuleCard {
  href: string;
  title: string;
  description: string;
  icon: ErpIconKey;
  toneClass: string;
  tenantAdminOnly?: boolean;
  requiresApprovalsAccess?: boolean;
  requiresPosAccess?: boolean;
}

const QUICK_MODULES: QuickModuleCard[] = [
  {
    href: "/pos",
    title: "Point of Sale",
    description: "Pair DPoP terminals, rotate EOEKs, and resolve offline sync queues.",
    icon: "pos",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
    requiresPosAccess: true,
  },
  {
    href: "/approvals",
    title: "Approval Inbox",
    description: "Review pending queues, bulk approve items, and track SLA timelines.",
    icon: "approvals",
    toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    requiresApprovalsAccess: true,
  },
  {
    href: "/workspace/controls",
    title: "Controls & SoD",
    description: "Set manager limits, configure SoD profiles, and manage auditor emails.",
    icon: "controls",
    toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/activity-log",
    title: "Activity Log",
    description: "Browse immutable audit events and export CSV trails.",
    icon: "audit",
    toneClass: "bg-tint-lavender text-[var(--tint-ink-lavender)]",
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/members",
    title: "Members & Deputies",
    description: "Onboard staff, transfer branches, and assign deputy approvers.",
    icon: "members",
    toneClass: "bg-tint-sky text-[var(--tint-ink-sky)]",
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/units",
    title: "Units & Branches",
    description: "Organize business units, branch timezones, and plan quotas.",
    icon: "units",
    toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/roles",
    title: "Roles & Permissions",
    description: "Manage built-in roles, SoD task markers, and custom templates.",
    icon: "roles",
    toneClass: "bg-tint-peach text-[var(--tint-ink-peach)]",
    tenantAdminOnly: true,
  },
  {
    href: "/profile/security",
    title: "Account Security",
    description: "Update your password, rotate POS/Online PINs, and manage 2FA.",
    icon: "settings",
    toneClass: "bg-tint-mint text-[var(--tint-ink-mint)]",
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
        : "Review Z-reports, resolve sync errors, and reconcile quarantined batches.",
    };
  });

  return (
    <section className="space-y-3 pt-1">
      <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
        Quick Access
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {visibleModules.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="group flex flex-col justify-between rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition hover:border-line-strong"
          >
            <div>
              <span
                className={`inline-flex size-9 items-center justify-center rounded-xl ${mod.toneClass}`}
              >
                <ErpSolidIcon name={mod.icon} solid className="size-4.5" />
              </span>
              <h3 className="mt-3 text-[15px] font-medium tracking-[-0.01em] text-ink">
                {mod.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{mod.description}</p>
            </div>
            <ErpCardActionPill className="mt-3 w-fit" />
          </Link>
        ))}
      </div>
    </section>
  );
}
