import type { ReactNode } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/shared/LogoMark";
import { cn } from "@/lib/utils";

export { LogoMark };

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Japra Technologies, back to home"
      className={cn("flex min-h-11 items-center gap-2.5 rounded-md", className)}
    >
      <LogoMark />
      <span className="font-display text-[0.9375rem] font-semibold uppercase tracking-[0.06em]">
        Japra
      </span>
      <span className="mono-tag border border-solid border-line px-1.5 py-0.5 text-[0.625rem] tracking-[0.06em] text-muted">
        v1.0
      </span>
    </Link>
  );
}

/** Section heading: no eyebrow; the heading carries itself. */
export function SectionHeading({
  id,
  title,
  intro,
  align = "start",
  className,
}: {
  id: string;
  title: ReactNode;
  intro?: ReactNode;
  align?: "start" | "center";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "max-w-[52rem]",
        align === "center" && "mx-auto text-center",
        className,
      )}
    >
      <h2
        id={id}
        className="h2 uppercase tracking-[-0.03em] text-[var(--nc-strong,var(--text))]"
        data-reveal
      >
        {title}
      </h2>
      {intro ? (
        <p
          className={cn(
            "mt-5 max-w-[40rem] font-mono text-[0.875rem] leading-[1.68] text-[var(--nc-muted,var(--muted))] sm:text-[0.9375rem]",
            align === "center" && "mx-auto",
          )}
          data-reveal
        >
          {intro}
        </p>
      ) : null}
    </div>
  );
}

const tintRing = "dark:ring-1 dark:ring-inset dark:ring-current/25";

export const tintClass = {
  lavender: `bg-tint-lavender text-[var(--tint-ink-lavender)] ${tintRing}`,
  mint: `bg-tint-mint text-[var(--tint-ink-mint)] ${tintRing}`,
  peach: `bg-tint-peach text-[var(--tint-ink-peach)] ${tintRing}`,
  sky: `bg-tint-sky text-[var(--tint-ink-sky)] ${tintRing}`,
} as const;

