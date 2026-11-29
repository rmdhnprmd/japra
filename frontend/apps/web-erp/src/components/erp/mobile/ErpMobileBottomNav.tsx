"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { buildDdnsNavigation } from "@/lib/workspace/ddnsNav";
import { isQuickSlotActive, resolveQuickSlotRoutes } from "@/lib/workspace/nav/quickSlots";
import type { SelectedScope } from "../WorkspaceContextProvider";
import { ErpSolidIcon } from "../shared/ErpSolidIcon";

interface ErpMobileBottomNavProps {
  context: WorkspaceContextDto;
  selectedScope: SelectedScope;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}

export function ErpMobileBottomNav({
  context,
  selectedScope,
  mobileMenuOpen,
  onOpenMobileMenu,
}: ErpMobileBottomNavProps) {
  const pathname = usePathname();
  const groups = buildDdnsNavigation(context, selectedScope);
  const slots = resolveQuickSlotRoutes(groups, 4);

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between rounded-[24px] border border-line bg-[var(--glass-strong)] px-2.5 py-2 mb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-dock)] backdrop-blur-xl lg:hidden"
    >
      {slots.map((slot) => {
        const active = !mobileMenuOpen && isQuickSlotActive(slot.href, pathname);
        return (
          <Link
            key={slot.key}
            href={slot.href}
            aria-label={slot.label}
            title={slot.label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex size-11 items-center justify-center rounded-[14px] transition-all duration-150",
              active
                ? "border border-line-strong bg-[#1c1e26] text-accent shadow-[0_6px_16px_-6px_rgba(213,145,254,0.35)] [.light_&]:border-black/5 [.light_&]:bg-white [.light_&]:text-[#111215] [.light_&]:shadow-sm"
                : "text-muted hover:text-ink",
            )}
          >
            <ErpSolidIcon name={slot.icon} solid className="size-5" />
            {active ? (
              <span
                className="absolute bottom-1 size-1 rounded-full bg-accent"
                aria-hidden
              />
            ) : null}
            <span className="sr-only">{slot.label}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={onOpenMobileMenu}
        aria-label="Menu"
        title="Menu"
        aria-expanded={mobileMenuOpen}
        className={cn(
          "relative flex size-11 items-center justify-center rounded-[14px] transition-all duration-150",
          mobileMenuOpen
            ? "border border-line-strong bg-[#1c1e26] text-accent shadow-[0_6px_16px_-6px_rgba(213,145,254,0.35)] [.light_&]:border-black/5 [.light_&]:bg-white [.light_&]:text-[#111215] [.light_&]:shadow-sm"
            : "text-muted hover:text-ink",
        )}
      >
        <ErpSolidIcon name="menu" solid={mobileMenuOpen} className="size-5" />
        <span className="sr-only">Menu</span>
      </button>
    </nav>
  );
}
