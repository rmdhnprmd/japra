import * as React from "react";
import { SidebarTenant } from "./tenant/types";
import { NavItem } from "./nav/types";
import { SidebarUser } from "./user/types";

// ============================================================================
// Domain Re-exports (Backward compatibility & unified access)
// ============================================================================

export * from "./brand/types";
export * from "./tenant/types";
export * from "./nav/types";
export * from "./nav/constants";
export * from "./collapse/types";
export * from "./user/types";

// ============================================================================
// Main Sidebar Props
// ============================================================================

export interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  activeItem?: string;
  onSelectItem?: (item: string) => void;
  brandName?: string;
  tagline?: string;
  tenant?: SidebarTenant;
  onTenantClick?: () => void;
  user?: SidebarUser;
  onUserClick?: () => void;
  navItems?: NavItem[];
  sectionLabel?: string;
  children?: React.ReactNode;
  className?: string;
}
