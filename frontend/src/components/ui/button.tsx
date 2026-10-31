import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "default"
    | "secondary"
    | "outline"
    | "ghost"
    | "destructive"
    | "link";
  size?: "xs" | "sm" | "md" | "icon";
  isLoading?: boolean;
}

/**
 * Japra ERP Button Component (CMP-001)
 *
 * Implements DS-000 shadcn Foundation v4.0 Nova style:
 * - 6 semantic intents: default, secondary, outline, ghost, destructive, link
 * - 4 sizes: xs (28px), sm (32px), md (36px), icon (32x32px)
 * - Strict focus ring (--ring), active scale, and loading state
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "default",
      size = "sm",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium font-sans transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] select-none cursor-pointer";

    const variantStyles: Record<NonNullable<ButtonProps["variant"]>, string> = {
      default:
        "bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs",
      secondary:
        "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-transparent",
      outline:
        "border border-border bg-background text-foreground hover:bg-muted shadow-xs",
      ghost:
        "text-foreground hover:bg-muted hover:text-foreground",
      destructive:
        "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-xs",
      link:
        "text-primary underline-offset-4 hover:underline p-0 h-auto font-normal",
    };

    const sizeStyles: Record<NonNullable<ButtonProps["size"]>, string> = {
      xs: "h-[28px] px-2.5 text-[12px] rounded-[6px] gap-1.5",
      sm: "h-[32px] px-3 text-[13px] rounded-[8px] gap-2",
      md: "h-[36px] px-4 text-[14px] rounded-[8px] gap-2",
      icon: "h-[32px] w-[32px] p-0 text-[13px] rounded-[8px]",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isLoading && (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";

