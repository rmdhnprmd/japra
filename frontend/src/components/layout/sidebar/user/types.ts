export interface SidebarUser {
  name: string;
  role: string;
  initials: string;
}

export interface SidebarUserAvatarProps {
  initials: string;
  name?: string;
  role?: string;
  onClick?: () => void;
  className?: string;
}

export interface SidebarUserInfoProps {
  name: string;
  role: string;
  onClick?: () => void;
  className?: string;
}

export interface SidebarUserCardProps {
  user: SidebarUser;
  isCollapsed?: boolean;
  onUserClick?: () => void;
  className?: string;
}

