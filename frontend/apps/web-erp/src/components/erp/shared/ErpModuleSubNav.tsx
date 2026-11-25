"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface ModuleSubTab {
  href: string;
  label: string;
  visible?: boolean;
}

export function ErpModuleSubNav({ tabs }: { tabs: readonly ModuleSubTab[] }) {
  const pathname = usePathname();
  const visibleTabs = tabs.filter((tab) => tab.visible !== false);

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-3">
      {visibleTabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              active
                ? "bg-accent-soft text-ink ring-1 ring-accent/30"
                : "text-muted hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
