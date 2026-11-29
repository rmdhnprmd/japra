"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AuthFormHeaderProps {
  as?: "h1" | "h2";
  title: string;
  description: ReactNode;
  eyebrow?: ReactNode;
  size?: "xs" | "sm" | "md" | "lg";
  descriptionClassName?: string;
}

const TITLE_SIZE_CLASSES = {
  xs: "text-[19px] leading-snug",
  sm: "text-[22px] tracking-tight",
  md: "text-[26px] leading-[1.15] tracking-[-0.025em]",
  lg: "text-[28px] leading-[1.15] tracking-[-0.025em]",
} as const;

const DESCRIPTION_SIZE_CLASSES = {
  xs: "mt-1 text-[12.5px]",
  sm: "mt-1 text-[13px]",
  md: "mt-1.5 text-[13.5px]",
  lg: "mt-1.5 text-[13.5px]",
} as const;

export function AuthFormHeader({
  as: Heading = "h1",
  title,
  description,
  eyebrow,
  size = "lg",
  descriptionClassName,
}: AuthFormHeaderProps) {
  return (
    <div>
      {eyebrow}
      <Heading className={cn("font-display font-semibold text-ink", TITLE_SIZE_CLASSES[size])}>
        {title}
      </Heading>
      <p
        className={cn(
          "leading-relaxed text-muted",
          DESCRIPTION_SIZE_CLASSES[size],
          descriptionClassName,
        )}
      >
        {description}
      </p>
    </div>
  );
}

/** Centered secondary prompt line rendered beneath auth forms. */
export function AuthFormFooterNote({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cn("text-center text-[12.5px] text-muted", className)}>{children}</p>;
}

/** Horizontal section divider with centered monospace label. */
export function AuthDivider({ label, className }: { label: string; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)} aria-hidden>
      <div className="h-px flex-1 bg-line" />
      <span className="font-mono text-[10px] tracking-wider text-muted">{label}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}
