export type DdnsNavIcon =
  | "approvals"
  | "dashboard"
  | "sales"
  | "purchasing"
  | "inventory"
  | "finance"
  | "hr"
  | "pos"
  | "manufacturing"
  | "projects"
  | "crm"
  | "assets"
  | "channels"
  | "units"
  | "members"
  | "roles"
  | "controls"
  | "billing"
  | "audit"
  | "settings";

export interface DdnsNavSubItem {
  key: string;
  label: string;
  href: string;
  locked?: boolean;
  lockedReason?: string;
}

export interface DdnsNavItem {
  key: string;
  label: string;
  href: string;
  icon: DdnsNavIcon;
  badge?: "Upgrade" | "Sprint 2B" | "Sprint 3+";
  pillLabel?: string;
  locked?: boolean;
  lockedReason?: string;
  implemented?: boolean;
  children?: DdnsNavSubItem[];
}

export interface DdnsNavGroup {
  key: "OPERATIONS" | "ADD_ON_MODULES" | "WORKSPACE" | "SYSTEM";
  label: string;
  showViewOnlyBadge: boolean;
  items: DdnsNavItem[];
}

export interface SidebarStatusCard {
  tone: "hard_suspended" | "suspended" | "grace" | "trial" | "deputy";
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface TopSystemBanner {
  priority: number;
  tone: "danger" | "warning" | "neutral";
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
}
