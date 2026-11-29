import type { WorkspaceContextDto } from "@japra/api-contract";
import type { SelectedScope } from "@/components/erp/WorkspaceContextProvider";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";

export interface CommandEntry {
  id: string;
  kind: "route" | "scope";
  title: string;
  subtitle: string;
  href?: string;
  scopeValue?: SelectedScope;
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
            title: sub.label,
            subtitle: `${group.label} › ${item.label}`,
            href: sub.href,
          });
        }
      } else {
        entries.push({
          id: `route:${item.key}`,
          kind: "route",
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
      title: "Profile & Display Name",
      subtitle: "Account › Settings",
      href: "/profile/security?tab=profile",
    },
    {
      id: "route:profile-security",
      kind: "route",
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
      title: `All business units (${context.organization.business_units.length})`,
      subtitle: "Switch workspace scope",
      scopeValue: "ALL",
    });

    for (const unit of context.organization.business_units) {
      for (const branch of unit.branches) {
        entries.push({
          id: `scope:${branch.id}`,
          kind: "scope",
          title: `${unit.name} › ${branch.name} (${branch.code})`,
          subtitle: `Switch branch · ${branch.timezone}`,
          scopeValue: branch.id,
        });
      }
    }
  }

  return entries;
}

export function filterCommandEntries(
  entries: readonly CommandEntry[],
  query: string,
  limit = 12,
): CommandEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries.slice(0, limit);
  return entries
    .filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) || entry.subtitle.toLowerCase().includes(q),
    )
    .slice(0, limit);
}
