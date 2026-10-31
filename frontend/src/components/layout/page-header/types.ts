import * as React from "react";
import { LucideIcon } from "lucide-react";

export type PageHeaderActionVariant = "primary" | "secondary" | "outline";

export interface PageHeaderAction {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  variant?: PageHeaderActionVariant;
  disabled?: boolean;
}

export interface PageHeaderTitleProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
}

export interface PageHeaderDateRangeProps {
  dateRange?: string;
  onClick?: () => void;
  className?: string;
}

export interface PageHeaderActionButtonProps extends PageHeaderAction {
  className?: string;
}

export interface PageHeaderActionsProps {
  dateRange?: string;
  onDateRangeClick?: () => void;
  primaryAction?: PageHeaderAction;
  secondaryAction?: PageHeaderAction;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export interface PageHeaderProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  description?: React.ReactNode;
  dateRange?: string;
  onDateRangeClick?: () => void;
  primaryAction?: PageHeaderAction;
  secondaryAction?: PageHeaderAction;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

