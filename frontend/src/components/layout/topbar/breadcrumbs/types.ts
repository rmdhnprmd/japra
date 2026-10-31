export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface TopbarBreadcrumbsProps {
  items?: BreadcrumbItem[];
  breadcrumbs?: BreadcrumbItem[]; // Alias for items
  onHomeClick?: () => void;
  className?: string;
}

export const DEFAULT_BREADCRUMBS: BreadcrumbItem[] = [
  { label: "Section" },
  { label: "Page Title" },
];

