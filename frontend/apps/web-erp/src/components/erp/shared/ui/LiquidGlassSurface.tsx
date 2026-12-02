import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

type LiquidGlassSurfaceProps<T extends ElementType> = {
  as?: T;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

/**
 * Apple-style liquid glass surface with a single backdrop-filter pass.
 * Styling lives in `styles/components/liquid-glass.css`; tune per-instance via the
 * `--lg-*` CSS variables (e.g. `[--lg-blur:12px]`) instead of stacking extra filters.
 */
export function LiquidGlassSurface<T extends ElementType = "div">({
  as,
  className,
  children,
  ...rest
}: LiquidGlassSurfaceProps<T>) {
  const Component: ElementType = as ?? "div";
  return (
    <Component className={cn("liquid-glass", className)} {...rest}>
      {children}
    </Component>
  );
}
