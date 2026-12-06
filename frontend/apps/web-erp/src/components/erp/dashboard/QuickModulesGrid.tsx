import Link from "next/link";
import { ErpSolidIcon } from "../shared/ui/ErpSolidIcon";
import type { QuickAccessCatalogItem } from "./customizer/quickAccessCatalog";
import { ErpCardActionPill } from "./widgets/ErpPills";

interface QuickModulesGridProps {
  items: QuickAccessCatalogItem[];
  enabled?: boolean;
}

export function QuickModulesGrid({ items, enabled = true }: QuickModulesGridProps) {
  if (!enabled || items.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3 pt-1">
      <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
        Quick Access
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {items.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="group flex flex-col justify-between rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition hover:border-line-strong"
          >
            <div>
              <span
                className={`inline-flex size-9 items-center justify-center rounded-xl ${mod.toneClass}`}
              >
                <ErpSolidIcon name={mod.icon} solid className="size-4.5" />
              </span>
              <h3 className="mt-3 text-[15px] font-medium tracking-[-0.01em] text-ink">
                {mod.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{mod.description}</p>
            </div>
            <ErpCardActionPill className="mt-3 w-fit" />
          </Link>
        ))}
      </div>
    </section>
  );
}
