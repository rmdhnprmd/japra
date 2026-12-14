import type { WorkspaceContextDto } from "@japra/api-contract";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import type { ErpIconKey } from "@/components/erp/shared/ui/ErpSolidIcon";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";

export interface CommandEntry {
  id: string;
  kind: "route" | "scope";
  group: "navigation" | "scope";
  icon: ErpIconKey;
  title: string;
  subtitle: string;
  href?: string;
  scopeValue?: SelectedScope;
  isCurrentScope?: boolean;
}

export function buildCommandEntries(
  context: WorkspaceContextDto,
  selectedScope: SelectedScope,
): CommandEntry[] {
  const entries: CommandEntry[] = [];
  const groups = buildDdnsNavigation(context, selectedScope);

  for (const group of groups) {
    for (const item of group.items) {
      if (!item.implemented || item.locked) continue;

      if (item.children && item.children.length > 0) {
        for (const sub of item.children) {
          if (sub.locked) continue;
          entries.push({
            id: `route:${sub.key}`,
            kind: "route",
            group: "navigation",
            icon: item.icon,
            title: sub.label,
            subtitle: `${group.label} › ${item.label}`,
            href: sub.href,
          });
        }
      } else {
        entries.push({
          id: `route:${item.key}`,
          kind: "route",
          group: "navigation",
          icon: item.icon,
          title: item.label,
          subtitle: group.label,
          href: item.href,
        });
      }
    }
  }

  entries.push(
    {
      id: "route:profile-settings",
      kind: "route",
      group: "navigation",
      icon: "settings",
      title: "Profile & Display Name",
      subtitle: "Account › Settings",
      href: "/profile/security?tab=profile",
    },
    {
      id: "route:profile-security",
      kind: "route",
      group: "navigation",
      icon: "controls",
      title: "Security & 2FA",
      subtitle: "Account › Profile",
      href: "/profile/security",
    },
  );

  const isTrialTa =
    context.user.is_tenant_admin &&
    (context.tenant?.status ?? "").toUpperCase() === "TRIAL";

  if (
    (context.user.is_tenant_admin && !isTrialTa) ||
    (!context.user.is_tenant_admin && context.deputy !== null)
  ) {
    entries.push({
      id: "scope:ALL",
      kind: "scope",
      group: "scope",
      icon: "units",
      title: `All business units (${context.organization.business_units.length})`,
      subtitle: "Switch workspace scope",
      scopeValue: "ALL",
      isCurrentScope: selectedScope === "ALL",
    });

    for (const unit of context.organization.business_units) {
      for (const branch of unit.branches) {
        entries.push({
          id: `scope:${branch.id}`,
          kind: "scope",
          group: "scope",
          icon: "units",
          title: `${unit.name} › ${branch.name} (${branch.code})`,
          subtitle: `Switch branch · ${branch.timezone}`,
          scopeValue: branch.id,
          isCurrentScope: selectedScope === branch.id,
        });
      }
    }
  }

  return entries;
}

export interface CommandSection {
  group: CommandEntry["group"];
  label: string;
  items: CommandEntry[];
}

const GROUP_LABELS: Record<CommandEntry["group"], string> = {
  navigation: "Navigation",
  scope: "Workspace Scope",
};

export function groupCommandEntries(entries: readonly CommandEntry[]): CommandSection[] {
  const navItems = entries.filter((entry) => entry.group === "navigation");
  const scopeItems = entries.filter((entry) => entry.group === "scope");
  const sections: CommandSection[] = [];

  if (navItems.length > 0) {
    sections.push({ group: "navigation", label: GROUP_LABELS.navigation, items: navItems });
  }
  if (scopeItems.length > 0) {
    sections.push({ group: "scope", label: GROUP_LABELS.scope, items: scopeItems });
  }

  return sections;
}

export function filterCommandEntries(
  entries: readonly CommandEntry[],
  query: string,
  limit = 14,
): CommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    const navigation = entries.filter((entry) => entry.group === "navigation").slice(0, 8);
    const scope = entries.filter((entry) => entry.group === "scope").slice(0, 6);
    return [...navigation, ...scope];
  }

  const titlePrefix: CommandEntry[] = [];
  const titleMatch: CommandEntry[] = [];
  const subtitleMatch: CommandEntry[] = [];

  for (const entry of entries) {
    const titleLower = entry.title.toLowerCase();
    const subtitleLower = entry.subtitle.toLowerCase();

    if (titleLower.startsWith(q)) {
      titlePrefix.push(entry);
    } else if (titleLower.includes(q)) {
      titleMatch.push(entry);
    } else if (subtitleLower.includes(q)) {
      subtitleMatch.push(entry);
    }
  }

  return [...titlePrefix, ...titleMatch, ...subtitleMatch].slice(0, limit);
}
