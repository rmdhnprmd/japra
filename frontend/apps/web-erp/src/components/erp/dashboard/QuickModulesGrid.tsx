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
}

const QUICK_MODULES: QuickModuleCard[] = [
  {
    href: "/pos",
    title: "Point of Sale",
    description: "Pairing terminal DPoP, EOEK 16-karakter, Sync Resolution Center, & pemulihan backup.",
    cta: "Buka POS Hub",
    icon: MonitorSmartphone,
    tone: "accent",
  },
  {
    href: "/approvals",
    title: "Approval Inbox",
    description: "Antrean persetujuan Primary DB, Bulk Approve 5 kriteria, eskalasi SoD, & timeline audit.",
    cta: "Buka inbox",
    icon: Inbox,
    requiresApprovalsAccess: true,
  },
  {
    href: "/workspace/controls",
    title: "Controls & SoD",
    description: "Batas Manajer, Hard Cap, penurunan profil CV, & rotasi Auditor Email 72 jam.",
    cta: "Kelola kontrol",
    icon: SlidersHorizontal,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/activity-log",
    title: "Activity Log",
    description: "Jejak audit append-only keyset pagination & ekspor CSV streaming.",
    cta: "Lihat log",
    icon: FileSearch,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/members",
    title: "Members & Deputies",
    description: "Registrasi staf 5 langkah, mutasi cabang, & delegasi Deputy Approver.",
    cta: "Kelola tim",
    icon: Users,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/units",
    title: "Units & Branches",
    description: "Unit bisnis, cabang, timezone WIB/WITA/WIT, dan validasi kuota paket.",
    cta: "Buka modul",
    icon: Building2,
    tenantAdminOnly: true,
  },
  {
    href: "/workspace/roles",
    title: "Roles & Permissions",
    description: "Peran bawaan imutabel, 9 Task Markers SoD, dan duplikasi peran kustom.",
    cta: "Buka modul",
    icon: KeyRound,
    tenantAdminOnly: true,
  },
  {
    href: "/profile/security",
    title: "Profile > Security",
    description: "Ubah kata sandi, rotasi PIN POS 6-digit, reset PIN Online TA (cooling 24j), & 2FA.",
    cta: "Kelola keamanan",
    icon: ShieldCheck,
    tone: "positive",
  },
];

interface QuickModulesGridProps {
  isTenantAdmin: boolean;
  canAccessApprovals?: boolean;
}

export function QuickModulesGrid({
  isTenantAdmin,
  canAccessApprovals = true,
}: QuickModulesGridProps) {
  const visibleModules = QUICK_MODULES.filter((mod) => {
    if (mod.tenantAdminOnly && !isTenantAdmin) return false;
    if (mod.requiresApprovalsAccess && !canAccessApprovals) return false;
    return true;
  });

  return (
    <section className="space-y-3">
      <h2 className="font-display text-base font-semibold text-ink">
        Akses Cepat Modul Governance &amp; Approvals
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
