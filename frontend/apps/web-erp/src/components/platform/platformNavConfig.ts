import type { PlatformRoleCode } from "@japra/api-contract";

export interface PlatformNavItem {
  href: string;
  label: string;
  group: "PLATFORM OPERATIONS" | "COMPLIANCE & SUPPORT" | "PUBLIC WEBSITE" | "PLATFORM SYSTEM";
  allowedRoles: readonly PlatformRoleCode[];
}

export const PLATFORM_NAV_ITEMS: readonly PlatformNavItem[] = [
  {
    href: "/admin/tenants",
    label: "Tenants",
    group: "PLATFORM OPERATIONS",
    allowedRoles: ["SUPER_ADMIN", "OPS_BILLING", "COMPLIANCE_OFFICER", "PLATFORM_SUPPORT"],
  },
  {
    href: "/admin/plans",
    label: "Plans & Pricing",
    group: "PLATFORM OPERATIONS",
    allowedRoles: ["SUPER_ADMIN", "OPS_BILLING", "COMPLIANCE_OFFICER", "PLATFORM_SUPPORT"],
  },
  {
    href: "/admin/subscriptions",
    label: "Subscriptions & Invoices",
    group: "PLATFORM OPERATIONS",
    allowedRoles: ["SUPER_ADMIN", "OPS_BILLING", "COMPLIANCE_OFFICER"],
  },
  {
    href: "/admin/modules",
    label: "Module Catalog",
    group: "PLATFORM OPERATIONS",
    allowedRoles: ["SUPER_ADMIN", "OPS_BILLING", "COMPLIANCE_OFFICER", "PLATFORM_SUPPORT"],
  },
  {
    href: "/admin/compliance",
    label: "Compliance & Audits",
    group: "COMPLIANCE & SUPPORT",
    allowedRoles: ["SUPER_ADMIN", "COMPLIANCE_OFFICER"],
  },
  {
    href: "/admin/support",
    label: "Support & Impersonate",
    group: "COMPLIANCE & SUPPORT",
    allowedRoles: ["SUPER_ADMIN", "PLATFORM_SUPPORT"],
  },
  {
    href: "/admin/public-site",
    label: "Public Site & Profile",
    group: "PUBLIC WEBSITE",
    allowedRoles: ["SUPER_ADMIN", "CONTENT_EDITOR"],
  },
  {
    href: "/admin/system",
    label: "System",
    group: "PLATFORM SYSTEM",
    allowedRoles: ["SUPER_ADMIN", "OPS_BILLING", "COMPLIANCE_OFFICER", "PLATFORM_SUPPORT"],
  },
];

export function defaultRouteForPlatformRole(role: string): string {
  return role === "CONTENT_EDITOR" ? "/admin/public-site" : "/admin/tenants";
}
