"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpSolidIcon, type ErpIconKey } from "../../shared/ui/ErpSolidIcon";

interface ErpBentoIconTitleProps {
  title: string;
  icon: ErpIconKey;
  iconToneClass?: string;
}

/**
 * Shared dashboard bento card icon pill + title heading.
 */
export function ErpBentoIconTitle({
  title,
  icon,
  iconToneClass = "bg-tint-lavender text-[var(--tint-ink-lavender)]",
}: ErpBentoIconTitleProps) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-xl ${iconToneClass}`}
      >
        <ErpSolidIcon name={icon} solid className="size-4" />
      </span>
      <h2 className="text-[15px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
    </div>
  );
}

interface ErpBentoCardProps extends ErpBentoIconTitleProps {
  badge?: ReactNode;
  headerHref?: string;
  headerCta?: string;
  headerRight?: ReactNode;
  justifyBetween?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Shared dashboard bento card frame with uniform icon/title header and optional pill link CTA.
 */
export function ErpBentoCard({
  title,
  icon,
  iconToneClass,
  badge,
  headerHref,
  headerCta = "Show",
  headerRight,
  justifyBetween = false,
  className,
  children,
}: ErpBentoCardProps) {
  return (
    <section
      className={cn(
        "flex h-full flex-col rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-card)]",
        justifyBetween && "justify-between",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <ErpBentoIconTitle title={title} icon={icon} iconToneClass={iconToneClass} />
          {badge}
        </div>
        {headerRight ??
          (headerHref ? (
            <ErpLinkButton
              href={headerHref}
              variant="surface"
              size="xs"
              rounded="full"
              className="shrink-0 whitespace-nowrap px-3 py-1"
            >
              {headerCta}
            </ErpLinkButton>
          ) : null)}
      </div>

      {children}
    </section>
  );
}
