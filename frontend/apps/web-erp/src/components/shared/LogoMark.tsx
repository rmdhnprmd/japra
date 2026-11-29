import { cn } from "@/lib/utils";

/** Brand mark: a balanced ledger — two bars of equal weight (DR = CR). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="4" fill="var(--accent)" />
      <rect x="7" y="10" width="18" height="3.5" rx="1" fill="var(--accent-ink)" />
      <rect x="7" y="18.5" width="13" height="3.5" rx="1" fill="var(--accent-ink)" opacity="0.65" />
    </svg>
  );
}
