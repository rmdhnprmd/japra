import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import type { ToastPosition } from "react-hot-toast";

export type ToastTone = "default" | "success" | "error" | "warning" | "info" | "loading";

export interface ToastToneTokens {
  iconSurfaceClass: string;
}

export interface ToastCardProps {
  tone?: ToastTone;
  icon?: ReactNode;
  children: ReactNode;
  ariaProps?: HTMLAttributes<HTMLDivElement>;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
  style?: CSSProperties;
}

export interface NotifyOptions {
  /** Optional stable ID to deduplicate or update an existing toast. */
  id?: string;
  /** Auto-dismiss duration in milliseconds. */
  duration?: number;
  /** Optional secondary detail line displayed below the main message. */
  description?: string;
  /** Optional per-toast position override. */
  position?: ToastPosition;
}

export interface NotifyPromiseMessages<T> {
  loading: string;
  success: string | ((value: T) => string);
  error: string | ((error: unknown) => string);
}

export interface AppToasterProps {
  /** Screen anchor for toast stack. */
  position?: ToastPosition;
  /** Stacking layer above modals/drawers. Defaults to 80. */
  zIndex?: number;
  /** Maximum simultaneously visible toasts before oldest auto-dismisses. Defaults to 3. */
  maxVisible?: number;
  /** Vertical gap between stacked toasts in px. Defaults to 10. */
  gutter?: number;
  /** Extra CSS properties merged into the toaster container. */
  containerStyle?: CSSProperties;
  /** Extra class names merged into the toaster container (always includes `no-print`). */
  containerClassName?: string;
}
