export interface SidebarTenant {
  name: string;
  plan: string;
  initials: string;
}

export interface SidebarTenantAvatarProps {
  initials: string;
  isCollapsed?: boolean;
  className?: string;
}

export interface SidebarTenantInfoProps {
  name: string;
  plan: string;
  className?: string;
}

export interface SidebarTenantSwitcherProps {
  tenant: SidebarTenant;
  isCollapsed?: boolean;
  onTenantClick?: () => void;
  className?: string;
}

