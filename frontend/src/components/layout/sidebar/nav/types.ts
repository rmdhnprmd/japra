import { LucideIcon } from "lucide-react";

export interface NavItem {
  id?: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number | null;
  href?: string;
}

export interface NavBadgeProps {
  badge?: string | number | null;
  isCollapsed?: boolean;
  className?: string;
}

export interface NavHeaderProps {
  label?: string;
  isCollapsed?: boolean;
  className?: string;
}

export interface SidebarNavItemProps {
  item: NavItem;
  isActive?: boolean;
  isCollapsed?: boolean;
  onSelect?: (item: string) => void;
  className?: string;
}

export interface SidebarNavProps {
  navItems: NavItem[];
  activeItem?: string;
  isCollapsed?: boolean;
  sectionLabel?: string;
  onSelectItem?: (item: string) => void;
  className?: string;
}
