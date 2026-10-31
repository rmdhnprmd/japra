export interface SidebarCollapseShortcutProps {
  shortcut?: string;
  className?: string;
}

export interface SidebarCollapseButtonProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  className?: string;
}

